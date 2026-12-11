import Stripe from "npm:stripe@18";
import {createClient} from "npm:@supabase/supabase-js@2";
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw Error("Missing configuration");return v};
Deno.serve(async req=>{
if(req.method!=="POST")return new Response("Method not allowed",{status:405});
try{
const stripe=new Stripe(env("STRIPE_SECRET_KEY"));
let event:Stripe.Event;
try{event=await stripe.webhooks.constructEventAsync(await req.text(),req.headers.get("stripe-signature")||"",env("STRIPE_WEBHOOK_SECRET"),undefined,Stripe.createSubtleCryptoProvider());}catch{return new Response("Invalid signature",{status:400});}
if(!["customer.subscription.created","customer.subscription.updated","customer.subscription.deleted","invoice.paid","invoice.payment_failed"].includes(event.type))return new Response("Ignored");
const obj=event.data.object as Stripe.Subscription|Stripe.Invoice;
const customer=typeof obj.customer==="string"?obj.customer:obj.customer?.id;if(!customer)throw Error("Missing customer");
const prices=new Map([["general",env("STRIPE_PRICE_GENERAL")],["pro",env("STRIPE_PRICE_PRO")],["premium",env("STRIPE_PRICE_PREMIUM")],["corporate",env("STRIPE_PRICE_CORPORATE")]].map(([a,b])=>[b,a]));
const all=await stripe.subscriptions.list({customer,status:"all",limit:100});
if(all.has_more)throw Error("Manual reconciliation required");
const live=all.data.filter(s=>["active","trialing"].includes(s.status));
if(live.length>1)throw Error("Multiple subscriptions");
const s=live[0];let plan="free",until:string|null=null;
if(s){if(s.items.data.length!==1||s.items.has_more)throw Error("Unexpected subscription items");const item=s.items.data[0];const p=prices.get(item.price.id);if(!p)throw Error("Unknown price");if(item.current_period_end*1000>Date.now()){plan=p;until=new Date(item.current_period_end*1000).toISOString();}}
const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
const {error}=await db.rpc("delivery_apply_billing",{p_event:event.id,p_customer:customer,p_subscription:s?.id??null,p_plan:plan,p_until:until,p_event_at:event.created});if(error)throw error;
return new Response("OK");
}catch{return new Response("Retry required",{status:503});}
});
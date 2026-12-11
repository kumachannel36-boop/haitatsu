import Stripe from "npm:stripe@18";
import {createClient} from "npm:@supabase/supabase-js@2";
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw Error("Missing configuration");return v};
Deno.serve(async req=>{
 const origin=Deno.env.get("WEB_ORIGIN")||"";
 const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Vary":"Origin"};
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(req.headers.get("origin")!==origin)return reply({error:"Forbidden"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!token)return reply({error:"Unauthorized"},401);
 const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);if(error||!user)return reply({error:"Unauthorized"},401);
 const stripe=new Stripe(env("STRIPE_SECRET_KEY"));
 const {action,plan}=await req.json();
 const prices:Record<string,string>={general:env("STRIPE_PRICE_GENERAL"),pro:env("STRIPE_PRICE_PRO"),premium:env("STRIPE_PRICE_PREMIUM"),corporate:env("STRIPE_PRICE_CORPORATE")};
 const {data:account,error:readError}=await db.from("delivery_billing_accounts").select("stripe_customer_id").eq("user_id",user.id).maybeSingle();if(readError)throw readError;
 let customer=account?.stripe_customer_id;
 if(action==="portal"){if(!customer)return reply({error:"No billing account"},404);const portal=await stripe.billingPortal.sessions.create({customer,return_url:env("WEB_RETURN_URL")});return reply({url:portal.url});}
 if(action!=="checkout"||typeof plan!=="string"||!Object.hasOwn(prices,plan))return reply({error:"Invalid plan"},400);
 const {data:membership,error:me}=await db.from("delivery_memberships").select("lifetime_vip").eq("user_id",user.id).maybeSingle();if(me)throw me;if(membership?.lifetime_vip)return reply({error:"VIP already active"},409);
 if(!customer){const c=await stripe.customers.create({metadata:{supabase_user_id:user.id}},{idempotencyKey:"delivery-customer-"+user.id});customer=c.id;const {error:e}=await db.from("delivery_billing_accounts").upsert({user_id:user.id,stripe_customer_id:customer},{onConflict:"user_id",ignoreDuplicates:true});if(e)throw e;const {data:saved,error:se}=await db.from("delivery_billing_accounts").select("stripe_customer_id").eq("user_id",user.id).single();if(se||!saved)throw Error("Account unavailable");customer=saved.stripe_customer_id;}
 const subscriptions=await stripe.subscriptions.list({customer,status:"all",limit:100});if(subscriptions.has_more||subscriptions.data.some(s=>!["canceled","incomplete_expired"].includes(s.status)))return reply({error:"Manage existing subscription in portal"},409);
 const open=await stripe.checkout.sessions.list({customer,status:"open",limit:1});if(open.data.length)return reply({error:"Checkout already pending"},409);
 const checkout=await stripe.checkout.sessions.create({customer,mode:"subscription",line_items:[{price:prices[plan],quantity:1}],success_url:env("WEB_RETURN_URL"),cancel_url:env("WEB_RETURN_URL"),client_reference_id:user.id,subscription_data:{metadata:{supabase_user_id:user.id}}},{idempotencyKey:"delivery-checkout-"+user.id+"-"+Math.floor(Date.now()/1800000)});
 return reply({url:checkout.url});
 }catch{return reply({error:"Billing unavailable"},503);}
});
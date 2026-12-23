import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = (name) => readFileSync(new URL("../src/app/services/technology/[slug]/" + name, import.meta.url), "utf8");
const transpile = (name, input = source(name)) => {
  const result = ts.transpileModule(input, {
    fileName: name, reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  assert.deepEqual(result.diagnostics, []);
  return result.outputText;
};
const checkoutJs = transpile("checkout.tsx");
const pageJs = transpile("page.tsx");
const jsx = (type, props) => ({type, props});
function find(node, predicate) {
  if (Array.isArray(node)) return node.flatMap((n) => find(n, predicate));
  if (!node || typeof node !== "object") return [];
  return [...(predicate(node) ? [node] : []), ...find(node.props?.children, predicate)];
}

function renderCheckout({paypalAvailable = true, publishableKey = null, nextResponses}) {
  const calls = [];
  const redirects = [];
  const payments = [];
  const refs = [];
  const listeners = new Map();
  const state = [];
  const fakeForm = {};
  const exports = {};
  runInNewContext(checkoutJs, {
    exports, URL,
    crypto: { randomUUID: () => "attempt-" + calls.length },
    FormData: class { get(key) { return ({name:"Sample", email:"sample@example.test", delivery:"remote", consent:"on", phone:"", notes:"", website:""})[key]; } },
    fetch: async (url, {body}) => {
      calls.push({url, body: JSON.parse(body)});
      return await nextResponses.shift();
    },
    window: {location: {assign: (href) => redirects.push(href)}, addEventListener: (name, fn)=>listeners.set(name, fn), removeEventListener: (name)=>listeners.delete(name)},
    require(name) {
      if (name === "react/jsx-runtime") return {jsx, jsxs: jsx};
      if (name === "react") return {
        useEffect: (fn) => fn(),
        useRef: (value) => { const ref = {current: refs.length === 0 ? fakeForm : refs.length === 1 ? {} : value}; refs.push(ref); return ref; },
        useState: (value) => { const index = state.push(value)-1; return [value, (v) => {state[index]=v;}]; },
      };
      if (name === "@stripe/stripe-js") return {
        loadStripe: async (key) => ({createEmbeddedCheckoutPage: async ({clientSecret}) => ({
          mount: () => payments.push({key, clientSecret}), destroy: () => {},
        })}),
      };
      throw Error("Unexpected dependency: "+name);
    },
  });
  const form = find(exports.default({slug:"chatgpt-dot", publishableKey, paypalAvailable}), (node)=>node.type==="form")[0];
  return {
    calls, redirects, payments, state,
    pageshow(persisted) {listeners.get("pageshow")?.({persisted});},
    submit(provider) {
      return form.props.onSubmit({preventDefault(){},nativeEvent:{submitter:{getAttribute:()=>provider}}});
    },
    form,
  };
}
const response=(contents,ok=true)=>({ok,json:async()=>contents});

test("sandbox approval is gated and sends only the canonical checkout fields", async () => {
  const w=renderCheckout({nextResponses:[response({approvalUrl:"https://www.sandbox.paypal.com/checkoutnow?token=sample"})]});
  await w.submit("paypal");
  assert.equal(w.calls[0].url,"/api/paypal/checkout");
  assert.equal(w.calls[0].body.kind,"technology");
  assert.equal(w.calls[0].body.order.slug,"chatgpt-dot");
  assert.equal(w.calls[0].body.order.consent,true);
  assert.equal("amount" in w.calls[0].body.order,false);
  assert.deepEqual(w.redirects,["https://www.sandbox.paypal.com/checkoutnow?token=sample"]);
  const disabled=renderCheckout({paypalAvailable:false,nextResponses:[]});
  await disabled.submit("paypal");
  assert.deepEqual(disabled.calls,[]);
  assert.equal(find(disabled.form,n=>n.type==="button"&&n.props.value==="paypal").length,0);
});

test("unexpected approval redirects fail closed", async () => {
  for (const approvalUrl of [
    "https://www.paypal.com/checkoutnow?token=sample",
    "https://www.sandbox.paypal.com.example.test/checkoutnow?token=sample",
    "https://www.sandbox.paypal.com/redirect?token=sample",
    "https://www.sandbox.paypal.com/checkoutnow",
  ]) {
    const w=renderCheckout({nextResponses:[response({approvalUrl})]});
    await w.submit("paypal");
    assert.deepEqual(w.redirects,[]);
    assert.match(w.state[2],/retry this order/);
  }
});

test("Stripe still uses the original endpoint and embedded form", async () => {
  const w=renderCheckout({publishableKey:"pk_test_fixture",nextResponses:[response({clientSecret:"fixture"})]});
  await w.submit("stripe");
  assert.equal(w.calls[0].url,"/api/technology/checkout");
  assert.equal(w.calls[0].body.slug,"chatgpt-dot");
  assert.equal("kind" in w.calls[0].body,false);
  assert.equal(w.payments.length,1);
  assert.equal(w.payments[0].key,"pk_test_fixture");
  assert.deepEqual(w.redirects,[]);
});

test("returning from the PayPal tab restores the original checkout without creating a new attempt", async () => {
  const w=renderCheckout({nextResponses:[response({approvalUrl:"https://www.sandbox.paypal.com/checkoutnow?token=sample"}),response({error:"Cancelled"},false)]});
  await w.submit("paypal");
  await w.submit("paypal");
  assert.equal(w.calls.length,1);
  w.pageshow(true);
  await w.submit("paypal");
  assert.equal(w.calls.length,2);
  assert.equal(w.calls[0].body.order.id,w.calls[1].body.order.id);
});

test("duplicate clicks lock the in-flight order; a failed checkout allows a same-ID retry", async () => {
  let finish;
  const pending=new Promise((resolve)=>{finish=resolve});
  const w=renderCheckout({nextResponses:[pending,response({error:"Sandbox unavailable"},false)]});
  const first=w.submit("paypal");
  await w.submit("paypal");
  assert.equal(w.calls.length,1);
  finish(response({error:"Sandbox unavailable"},false));
  await first;
  await w.submit("paypal");
  assert.equal(w.calls.length,2);
  assert.equal(w.calls[1].body.order.id,w.calls[0].body.order.id);
});

async function renderOffer({purchase, host, tenantSlug="galveston"}) {
  const exports={};
  const Checkout=()=>null;
  runInNewContext(pageJs,{
    exports, process:{env:{}},
    require(name) {
      if (name==="react/jsx-runtime") return {jsx,jsxs:jsx};
      if (name==="next/link") return {__esModule:true,default:"Link"};
      if (name==="next/navigation") return {notFound:()=>{throw Error("not found");}};
      if (name==="next/headers") return {headers:async()=>({get:()=>host})};
      if (name==="@/lib/tenant") return {getTenant:async()=>({slug:tenantSlug})};
      if (name==="@/lib/technology-catalog") return {findTechnologyOffer:()=>({title:"Fixture",slug:"fixture",purchase}),technologyPrice:()=>"$42"};
      if (name==="@/lib/technology-payments") return {allowedTechnologyOrigin:()=>false,checkoutPublishableKey:()=>null};
      if (name==="@/lib/paypal-checkout") return {paypalCheckoutAvailable:(requestHost)=>requestHost==="sandbox.example.test"};
      if (name==="./checkout") return {default:Checkout};
      throw Error("Unexpected dependency: "+name);
    },
  });
  const output=await exports.default({params:Promise.resolve({slug:"fixture"})});
  return { checkout: find(output,node=>node.type===Checkout), links:find(output,node=>node.type==="Link") };
}
test("only fixed-price GVO offers on the enabled sandbox host display PayPal", async () => {
  const fixture={purchase:"fixed",host:"sandbox.example.test"};
  const fixed=await renderOffer(fixture);
  assert.equal(fixed.checkout[0]?.props.paypalAvailable,true);
  assert.equal((await renderOffer({...fixture,host:"galvestonvirtualoffices.com"})).checkout.length,0);
  assert.equal((await renderOffer({...fixture,tenantSlug:"other"})).checkout.length,0);
  const quote=await renderOffer({...fixture,purchase:"quote"});
  assert.equal(quote.checkout.length,0);
  assert.ok(quote.links.some(n=>n.props.href==="/contact?technology=fixture"));
});

const invoiceSource = (name) => readFileSync(new URL("../src/app/dashboard/invoices/[id]/" + name, import.meta.url), "utf8");
const invoiceJs = transpile("page.tsx",invoiceSource("page.tsx"));
const invoiceButtonJs = transpile("sandbox-paypal-checkout.tsx",invoiceSource("sandbox-paypal-checkout.tsx"));

async function renderInvoice({approval=true,status="awaiting_payment",print,ownerTenant="gvo",host="sandbox.example.test",flag="true",lookupFails=false}={}) {
  const exports={};
  const calls=[];
  const SandboxButton=()=>null;
  const db={};
  runInNewContext(invoiceJs,{
    exports,process:{env:{GVO_PAYPAL_SANDBOX_INVOICES_ENABLED:flag}},
    require(name) {
      if (name==="react/jsx-runtime") return {jsx,jsxs:jsx};
      if (name==="next/link") return {default:"Link"};
      if (name==="next/navigation") return {notFound:()=>{throw Error("not found")}};
      if (name==="next/headers") return {headers:async()=>({get:()=>host})};
      if (name==="@/lib/supabase/server") return {createClient:async()=>({from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{id:"invoice-fixture",status,amount_cents:5000}})})})})})};
      if (name==="@/lib/session") return {requireProfile:async()=>({id:"owner-fixture",tenant_id:ownerTenant})};
      if (name==="@/components/status-badge") return {default:"StatusBadge"};
      if (name==="@/lib/format") return {money:()=>"$50",dateLabel:()=>""};
      if (name==="@/lib/tenant") return {getTenant:async()=>({id:"gvo",slug:"galveston"})};
      if (name==="./print-button") return {default:"PrintButton",AutoPrint:"AutoPrint"};
      if (name==="./sandbox-paypal-checkout") return {default:SandboxButton};
      if (name==="@/lib/supabase/admin") return {createAdminClient:()=>db};
      if (name==="@/lib/paypal-checkout") return {paypalCheckoutAvailable:(requestHost)=>requestHost==="sandbox.example.test"};
      if (name==="@/lib/paypal-server") return {invoiceEligible:async (...args)=>{
        calls.push(args);
        if (lookupFails) throw Error("unavailable");
        return approval?{cents:5000}:null;
      }};
      throw Error("Unexpected dependency: "+name);
    },
  });
  const output=await exports.default({params:Promise.resolve({id:"invoice-fixture"}),searchParams:Promise.resolve({print})});
  return {buttons:find(output,node=>node.type===SandboxButton),calls,checks:find(output,(node)=>node.type==="h2"&&node.props.children==="Pay by business check")};
}
test("only an explicitly approved existing sandbox invoice offers PayPal without changing check instructions",async()=>{
  const approved=await renderInvoice();
  assert.equal(approved.buttons[0]?.props.invoiceId,"invoice-fixture");
  assert.equal(approved.checks.length,1);
  assert.deepEqual(approved.calls[0].slice(1),["invoice-fixture","owner-fixture","gvo"]);
  for(const variant of [
    {approval:false},{status:"paid"},{status:"void"},{print:"1"},{ownerTenant:"other"},
    {host:"galvestonvirtualoffices.com"},{flag:"false"},{lookupFails:true},
  ]) {
    const blocked=await renderInvoice(variant);
    assert.equal(blocked.buttons.length,0,JSON.stringify(variant));
  }
});
test("approved invoice control posts only the authenticated invoice ID and accepts sandbox approval",async()=>{
  const exports={}, calls=[], redirects=[];
  runInNewContext(invoiceButtonJs,{
    exports, URL,
    fetch: async (url,options)=>{calls.push({url,body:JSON.parse(options.body)});
      return response({approvalUrl:"https://www.sandbox.paypal.com/checkoutnow?token=sample"});},
    window:{location:{assign:(href)=>redirects.push(href)},addEventListener(){},removeEventListener(){}},
    require(name) {
      if (name==="react/jsx-runtime") return {jsx,jsxs:jsx};
      if (name==="react") return {useRef:(v)=>({current:v}),useState:(v)=>[v,()=>{}],useEffect:(fn)=>fn()};
      throw Error("Unexpected dependency: "+name);
    },
  });
  const btn=find(exports.default({invoiceId:"invoice-fixture"}),node=>node.type==="button")[0];
  await btn.props.onClick();
  assert.deepEqual(calls,[{url:"/api/paypal/checkout",body:{kind:"invoice",id:"invoice-fixture"}}]);
  assert.deepEqual(redirects,["https://www.sandbox.paypal.com/checkoutnow?token=sample"]);
});

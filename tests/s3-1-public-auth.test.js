// S3.1 public Auth screens — stage-only until reviewed and authorized.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S31 = require('../public-auth.js');
const read = p => fs.readFileSync(path.resolve(__dirname,'..',p), 'utf8');
const USER_EMAIL = 'someone+test@example.invalid';
const SAMPLE_PASSWORD = 'A-safe-passphrase-17';

const STAGE_URL='https://dugmhngrfkuieeletatb.supabase.co';
// The module exactly as the US-STAGING preview ships it.
async function stagedModule() {
  const {isolateStagingPublicAuth}=await import('../scripts/build-s31-staging-preview.mjs');
  const mod={exports:{}};
  new Function('module','window',isolateStagingPublicAuth(read('public-auth.js')))(mod,undefined);
  return mod.exports;
}

function fakeAuth() {
  const calls=[];
  const auth={
    calls,
    signUp: async x=>{calls.push(['signUp', x]);return {data:{user:{id:'synthetic'},session:null},error:null};},
    resend: async x=>{calls.push(['resend',x]);return {error:null};},
    resetPasswordForEmail: async x=>{calls.push(['resetPasswordForEmail',x]);return {error:null};},
    updateUser: async x=>{calls.push(['updateUser',x]);return {error:null};},
    signOut: async x=>{calls.push(['signOut',x]);return {error:null};},
  };
  return auth;
}

test('stage gate rejects production, lookalike origins and non-Supabase URL',async()=>{
  // Committed source (production web and Android): no US-STAGING reference at all.
  assert.doesNotMatch(read('public-auth.js'),/dugmhngrfkuieeletatb/);
  assert.equal(S31.isStagingEndpoint(STAGE_URL),false);
  const staged=await stagedModule();
  assert.equal(staged.isStagingEndpoint(STAGE_URL),true);
  for(const host of [
    'https://iiakdfsxpywdkxravqjh.supabase.co',
    'https://dugmhngrfkuieeletatb.supabase.co.evil.tld',
    'http://dugmhngrfkuieeletatb.supabase.co',
    'https://evil.tld/dugmhngrfkuieeletatb.supabase.co', ''
  ])assert.equal(staged.isStagingEndpoint(host),false);
  const {isolateStagingPublicAuth}=await import('../scripts/build-s31-staging-preview.mjs');
  assert.throws(()=>isolateStagingPublicAuth(isolateStagingPublicAuth(read('public-auth.js'))),'never apply stage rewrite twice');
  // Since the 25/10/2026 release production mounts signup; any other backend never does.
  for(const endpoint of ['https://evil.tld','https://iiakdfsxpywdkxravqjh.supabase.co.evil.tld',''])
    assert.equal(S31.mount({auth:fakeAuth(),endpoint,
      openStep:()=>{throw Error('an unknown backend must never mount signup UI');},document:{}}),null);
  const app=read('app.js');
  assert.match(app,/UsPublicAuthS31\?\.mount\(/);
  assert.match(app,/endpoint: SB_URL/);
  assert.match(app,/event==='PASSWORD_RECOVERY'/);
  assert.match(app,/if\(window\.usS31Auth\?\.recoveryActive\)/);
});

test('registration validates credentials locally before any provider call',async()=>{
  const auth=fakeAuth(),ctrl=S31.createController({auth});
  assert.equal((await ctrl.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD})).ok,false);
  ctrl.navigate('signup');
  assert.equal((await ctrl.register({email:'not-an-email',password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD})).ok,false);
  assert.equal((await ctrl.register({email:USER_EMAIL,password:'short',confirm:'short'})).ok,false);
  assert.equal((await ctrl.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:'mismatch'})).ok,false);
  assert.equal(auth.calls.length,0);
  assert.equal(S31.passwordValid('a'.repeat(73)),false);
  assert.equal(S31.passwordValid('a'.repeat(10)),true);
});

test('successful register remains unpaired until verified login and never records a password',async()=>{
  const auth=fakeAuth(),states=[],ctrl=S31.createController({auth,onChange:s=>states.push(s)});
  ctrl.navigate('signup');
  const result=await ctrl.register({email:'  SOMEONE+test@example.invalid ',password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD,terms:true});
  assert.equal(result.ok,true);
  assert.equal(ctrl.state.mode,'verify');
  assert.equal(ctrl.state.kind,'success');
  assert.match(ctrl.state.message,/istruzioni/);
  assert.equal(auth.calls[0][1].email,USER_EMAIL);
  assert.equal(auth.calls[0][1].password,SAMPLE_PASSWORD);
  assert.equal(JSON.stringify(states).includes(SAMPLE_PASSWORD),false);
  await ctrl.resend();
  assert.deepEqual(auth.calls[1],['resend',{type:'signup',email:USER_EMAIL}]);
  ctrl.navigate('login');
  assert.equal((await ctrl.resend()).ok,false);
});

test('1.0 A1: sign-up needs the 18+ and Terms box and records it, with the language, on the account',async()=>{
  const auth=fakeAuth(),ctrl=S31.createController({auth});ctrl.navigate('signup');
  for(const terms of [undefined,false,'true',1]){
    const refused=await ctrl.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD,terms});
    assert.equal(refused.ok,false);assert.equal(refused.kind,'terms');
  }
  assert.equal(auth.calls.length,0,'no provider call without the box');
  assert.equal(ctrl.state.kind,'error');assert.match(ctrl.state.message,/almeno 18 anni/);
  const before=Date.now();
  assert.equal((await ctrl.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD,terms:true,locale:'en'})).ok,true);
  const [name,args]=auth.calls[0];
  assert.equal(name,'signUp');assert.equal(args.email,USER_EMAIL);assert.equal(args.password,SAMPLE_PASSWORD);
  assert.deepEqual(Object.keys(args.options.data).sort(),['locale','terms_accepted_at']);
  assert.equal(args.options.data.locale,'en');
  assert.match(args.options.data.terms_accepted_at,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(Date.parse(args.options.data.terms_accepted_at)>=before);
  const other=fakeAuth(),c2=S31.createController({auth:other});c2.navigate('signup');
  await c2.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD,terms:true,locale:'<script>'});
  assert.equal(other.calls[0][1].options.data.locale,'it','only a known language is recorded');
  // The box sits in the form, before "Registrati"; its two links are named by data-us-legal.
  const form=read('index.html').match(/<form[^>]*id="usSignup"[\s\S]*?<\/form>/)?.[0]||'';
  assert.match(form,/<input id="usSignupTerms" type="checkbox" required>/);
  assert.ok(form.indexOf('usSignupTerms')<form.indexOf('id="usSignupSubmit"'));
  assert.match(form,/Ho almeno 18 anni e accetto i <a data-us-legal="terms">Termini<\/a> e la <a data-us-legal="privacy">Privacy<\/a>/);
  // Links only to published https pages; a release needs both.
  assert.equal(S31.legalUrl('http://example.invalid/termini'),'');assert.equal(S31.legalUrl('javascript:alert(1)'),'');
  assert.equal(S31.legalUrl('https://example.invalid/termini'),'https://example.invalid/termini');
  assert.deepEqual(Object.keys(S31.LEGAL_URLS).sort(),['privacy','terms']);
  if(S31.PRODUCTION_SIGNUP_RELEASED)for(const url of Object.values(S31.LEGAL_URLS))assert.notEqual(S31.legalUrl(url),'','published Terms and Privacy before release');
});

test('duplicate-email provider response is not echoed as an account existence disclosure',async()=>{
  const auth=fakeAuth();
  auth.signUp=async x=>{auth.calls.push(['signUp',x]);return {data:{},error:{code:'user_already_exists',message:'User already registered'}};};
  const ctrl=S31.createController({auth});ctrl.navigate('signup');
  await ctrl.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD,terms:true});
  assert.equal(ctrl.state.message.includes('User already registered'),false);
  assert.equal(ctrl.state.message.includes(USER_EMAIL),false);
  assert.equal(ctrl.state.mode,'verify','duplicate email must not be distinguishable from signup success');
  assert.equal(ctrl.state.kind,'success');
});

test('password recovery missing account receives same neutral message as an existing account',async()=>{
  const auth=fakeAuth();
  auth.resetPasswordForEmail=async()=>({error:{code:'user_not_found',message:'email not found'}});
  const ctrl=S31.createController({auth});
  ctrl.navigate('forgot');
  const result=await ctrl.forgot(USER_EMAIL);
  assert.equal(result.ok,true);
  assert.equal(ctrl.state.kind,'success');
  assert.equal(ctrl.state.message.includes('not found'),false);
});

test('provider disabled email confirmations: explicitly reject immediately authenticated signup',async()=>{
  const auth=fakeAuth();auth.signUp=async()=>({data:{session:{access_token:'synthetic'}},error:null});
  const ctrl=S31.createController({auth});ctrl.navigate('signup');
  const result=await ctrl.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD,terms:true});
  assert.equal(result.ok,false);
  assert.equal(result.kind,'confirmation_required');
  assert.equal(auth.calls[0][0],'signOut');
  assert.equal(ctrl.state.mode,'signup');
});

test('a pending registration is single-flight and cannot commit after account reset',async()=>{
  const auth=fakeAuth();let resolve;
  auth.signUp=()=>new Promise(r=>{resolve=r;});
  const ctrl=S31.createController({auth});ctrl.navigate('signup');
  const attempt=ctrl.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD,terms:true});
  assert.equal((await ctrl.register({email:USER_EMAIL,password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD,terms:true})).kind,'busy');
  ctrl.reset();
  resolve({data:{session:null,user:{id:'synthetic'}},error:null});
  assert.equal((await attempt).kind,'stale');
  assert.equal(ctrl.state.mode,'login');
});

test('password recovery emails are generic and do not open a private session',async()=>{
  const auth=fakeAuth(),ctrl=S31.createController({auth});ctrl.navigate('forgot');
  const result=await ctrl.forgot(USER_EMAIL);
  assert.equal(result.ok,true);
  assert.deepEqual(auth.calls[0],['resetPasswordForEmail',USER_EMAIL]);
  assert.equal(ctrl.state.mode,'forgot');
  assert.equal(JSON.stringify(ctrl.state).includes(USER_EMAIL),false);
  assert.equal((await ctrl.completeRecovery({password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD})).kind,'recovery_not_authorized');
  assert.equal(auth.calls.filter(x=>x[0]==='updateUser').length,0);
});

test('recovery token must be represented by Supabase PASSWORD_RECOVERY event, then update and sign out',async()=>{
  const auth=fakeAuth(),ctrl=S31.createController({auth});
  ctrl.onRecoverySession();
  assert.equal(ctrl.state.recoveryActive,true);
  assert.equal(ctrl.state.mode,'new-password');
  assert.equal((await ctrl.completeRecovery({password:'x',confirm:'x'})).ok,false);
  assert.equal((await ctrl.completeRecovery({password:SAMPLE_PASSWORD,confirm:'wrong'})).ok,false);
  const result=await ctrl.completeRecovery({password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD});
  assert.equal(result.ok,true);
  assert.deepEqual(auth.calls.map(x=>x[0]),['updateUser','signOut']);
  assert.equal(ctrl.state.recoveryActive,false);
  assert.equal(ctrl.state.mode,'login');
});

// Bug hunting 18/12/2026: supabase-js announces SIGNED_OUT (and the app resets the
// controller) before signOut resolves; the confirmation must still reach the sign-in.
test('recovery: «Password aggiornata» survives the SIGNED_OUT reset and waits for the sign-in line',async()=>{
  const auth=fakeAuth();let ctrl;
  auth.signOut=async x=>{auth.calls.push(['signOut',x]);ctrl.reset();return {error:null};};
  ctrl=S31.createController({auth});
  ctrl.onRecoverySession();
  const result=await ctrl.completeRecovery({password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD});
  assert.equal(result.ok,true);
  assert.equal(ctrl.state.mode,'login');
  assert.deepEqual(ctrl.takeNotice(),{text:'Password aggiornata. Ora accedi con la nuova password.',kind:'success'});
  assert.equal(ctrl.takeNotice(),null,'said once');
});

test('recovery: the same or a weak password says so; Annulla leaves without changing it',async()=>{
  for(const [code,text] of [['same_password',/diversa da quella di prima/],['weak_password',/troppo facile/]]){
    const auth=fakeAuth();
    auth.updateUser=async x=>{auth.calls.push(['updateUser',x]);return {error:{code,status:422,message:'x'}};};
    const ctrl=S31.createController({auth});
    ctrl.onRecoverySession();
    const result=await ctrl.completeRecovery({password:SAMPLE_PASSWORD,confirm:SAMPLE_PASSWORD});
    assert.equal(result.ok,false);
    assert.match(ctrl.state.message,text);
    assert.equal(ctrl.state.mode,'new-password');
  }
  const auth=fakeAuth(),ctrl=S31.createController({auth});
  ctrl.onRecoverySession();
  const out=await ctrl.cancelRecovery();
  assert.equal(out.ok,true);
  assert.deepEqual(auth.calls.map(x=>x[0]),['signOut']);
  assert.equal(ctrl.state.recoveryActive,false);
  assert.equal(ctrl.state.mode,'login');
  assert.equal(ctrl.takeNotice(),null);
});

test('S3.1 isolated preview switches only browser backend and Auth storage, never production source',async()=>{
  const {isolateStagingPreview} = await import('../scripts/build-s31-staging-preview.mjs');
  const fakeKey='sb_publishable_'+'A'.repeat(36);
  const prodApp=read('app.js'),prodIndex=read('index.html');
  const out=isolateStagingPreview(prodApp,prodIndex,fakeKey);
  assert.equal(out.app.includes("const SB_URL = 'https://dugmhngrfkuieeletatb.supabase.co';"),true);
  assert.equal(out.app.includes("'sb-dugmhngrfkuieeletatb-auth-token'"),true);
  assert.equal(out.app.includes('iiakdfsxpywdkxravqjh'),false);
  assert.equal(out.index.includes('iiakdfsxpywdkxravqjh'),false);
  assert.ok(out.index.includes('dugmhngrfkuieeletatb.supabase.co'));
  assert.ok(prodApp.includes('iiakdfsxpywdkxravqjh'), 'production source is unchanged');
  assert.throws(()=>isolateStagingPreview(prodApp,prodIndex,'service_role_abc'));
  assert.throws(()=>isolateStagingPreview(out.app,out.index,fakeKey),'never apply stage rewrite twice');
});

test('both target build bundles include every new source asset and staged inputs stay isolated',()=>{
  const index=read('index.html'),capacitor=read('scripts/build-capacitor-web.mjs'),web=read('scripts/build-cloudflare-pages.mjs');
  for(const name of ['public-auth.js','public-auth.css']) {
    assert.match(index,new RegExp(name.replace('.','\\.')));
    assert.ok(capacitor.includes("'"+name+"'"),'Capacitor missing '+name);
    assert.ok(web.includes("'"+name+"'"),'Cloudflare missing '+name);
  }
  for(const id of ['usSignup','usVerifyEmail','usForgotPassword','usRecovery','usPublicAuthActions']) {
    assert.ok(index.includes('id="'+id+'"'));
  }
  assert.match(read('app.js'), /const SB_URL = 'https:\/\/iiakdfsxpywdkxravqjh\.supabase\.co'/);
  assert.doesNotMatch(read('public-auth.js'), /service.role|secret.key|localStorage|sessionStorage/i);
});

test('production signup is a single explicit release switch, released by the founder on 25/10/2026',async()=>{
  // Flipping PRODUCTION_SIGNUP_RELEASED is a founder release decision: it must
  // change this assertion together with docs/store/US_S3_1_PRODUCTION_AUTH_RELEASE.md.
  assert.equal(S31.PRODUCTION_SIGNUP_RELEASED,true);
  const prod='https://iiakdfsxpywdkxravqjh.supabase.co',stage='https://dugmhngrfkuieeletatb.supabase.co';
  assert.equal(S31.publicAuthEnabled(prod),true,'production shows signup');
  assert.equal(S31.publicAuthEnabled(stage),false,'committed source names no staging origin');
  assert.equal(S31.publicAuthEnabled(prod,false),false,'the switch still gates it');
  assert.equal((await stagedModule()).publicAuthEnabled(stage),true,'the US-STAGING preview shows it');
  assert.equal(S31.publicAuthEnabled(prod,true),true,'released build shows signup on production');
  for(const host of ['https://iiakdfsxpywdkxravqjh.supabase.co.evil.tld','http://iiakdfsxpywdkxravqjh.supabase.co','https://evil.tld',''])
    assert.equal(S31.publicAuthEnabled(host,true),false);
  assert.equal(S31.publicAuthEnabled(prod,'true'),false,'only a real boolean releases');
  const doc=read('docs/store/US_S3_1_PRODUCTION_AUTH_RELEASE.md');
  assert.match(doc,/PRODUCTION_SIGNUP_RELEASED/);
  assert.match(doc,/enable_signup/);
});

test('password policy is identical in the controller, the forms and the release checklist',()=>{
  assert.equal(S31.PASSWORD_MIN,10);
  assert.equal(S31.PASSWORD_MAX,72);
  assert.equal(S31.passwordValid('a'.repeat(9)),false);
  assert.equal(S31.passwordValid(' '+'a'.repeat(10)),false);
  const index=read('index.html');
  for(const id of ['usSignupPassword','usSignupConfirm','usRecoveryPassword','usRecoveryConfirm']) {
    const tag=index.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'))?.[0]||'';
    assert.match(tag,/minlength="10"/,id);
    assert.match(tag,/maxlength="72"/,id);
  }
  assert.match(read('docs/store/US_S3_1_PRODUCTION_AUTH_RELEASE.md'),/Minimum password length[^\n]*10/i);
});

test('us-staging-s31 Cloudflare builds of other branches publish only a static placeholder',async()=>{
  const {APPROVED_BRANCH,PLACEHOLDER_HTML}=await import('../scripts/build-s31-staging-preview.mjs');
  assert.equal(APPROVED_BRANCH,'mission/us-store-s3-1-public-auth-staging-20261011');
  assert.doesNotMatch(PLACEHOLDER_HTML,/supabase|sb_publishable|<script/i);
  assert.match(read('scripts/build-s31-staging-preview.mjs'),/CF_PAGES_BRANCH !== APPROVED_BRANCH/);
});

// PR #251, #253, #255: the placeholder build then failed in minify-web. The
// chain of build:us-staging-pages runs on copies of the two scripts in a temp
// root, because dist/s31-staging-preview is tracked in git.
test('us-staging-s31: the placeholder survives minify-web, a broken bundle still does not',()=>{
  const {execFileSync}=require('node:child_process');
  const os=require('node:os');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'us-s31-'));
  try {
    fs.mkdirSync(path.join(root,'scripts'));
    for(const f of ['build-s31-staging-preview.mjs','minify-web.mjs']) fs.copyFileSync(path.resolve(__dirname,'..','scripts',f),path.join(root,'scripts',f));
    const run=(script,args,env)=>execFileSync(process.execPath,[path.join(root,'scripts',script),...args],{cwd:root,env:{...process.env,...env},stdio:'pipe'});
    const env={CF_PAGES:'1',CF_PAGES_BRANCH:'claude/some-pr-branch',US_S31_STAGING_PREVIEW:'true'};
    run('build-s31-staging-preview.mjs',[],env);
    run('minify-web.mjs',['dist/s31-staging-preview'],env);
    const out=path.join(root,'dist','s31-staging-preview');
    assert.deepEqual(fs.readdirSync(out),['index.html']);
    assert.match(fs.readFileSync(path.join(out,'index.html'),'utf8'),/This branch is not a US-STAGING preview/);
    fs.writeFileSync(path.join(out,'index.html'),'<!doctype html><p>half a bundle</p>\n');
    assert.throws(()=>run('minify-web.mjs',['dist/s31-staging-preview'],env),/does not look like a US web bundle/);
  } finally {
    fs.rmSync(root,{recursive:true,force:true});
  }
});

test('beta fix 28/10: back from the email link, the verify step signs in by itself', async () => {
  let verified = false;
  const auth = fakeAuth();
  auth.signInWithPassword = async (x) => {
    auth.calls.push(['signInWithPassword', x]);
    return verified
      ? { data: { user: { id: 'u1' }, session: { user: { id: 'u1' } } }, error: null }
      : { data: { user: null, session: null }, error: { code: 'email_not_confirmed' } };
  };
  const ctrl = S31.createController({ auth });
  assert.equal((await ctrl.enterIfVerified()).kind, 'mode', 'nothing to try before a sign-up');
  ctrl.navigate('signup');
  await ctrl.register({ email: USER_EMAIL, password: SAMPLE_PASSWORD, confirm: SAMPLE_PASSWORD, terms: true });
  assert.equal(ctrl.state.mode, 'verify');
  const early = await ctrl.enterIfVerified(0);
  assert.deepEqual([early.ok, early.kind], [false, 'not_yet']);
  assert.equal(ctrl.state.mode, 'verify', 'not verified yet: stays, says nothing new');
  assert.equal(ctrl.state.kind, 'success');
  verified = true;
  assert.deepEqual(await ctrl.enterIfVerified(20000), { ok: true, kind: 'signed_in', userId: 'u1' });
  assert.deepEqual(auth.calls.filter(([n]) => n === 'signInWithPassword').at(-1)[1], { email: USER_EMAIL, password: SAMPLE_PASSWORD });
  assert.equal((await ctrl.enterIfVerified(40000)).kind, 'mode', 'the password is forgotten once used');
});

test('beta fix 28/10: leaving the verify step forgets the password', async () => {
  const auth = fakeAuth();
  auth.signInWithPassword = async (x) => { auth.calls.push(['signInWithPassword', x]); return { data: { session: { user: { id: 'u1' } } }, error: null }; };
  const ctrl = S31.createController({ auth });
  ctrl.navigate('signup');
  await ctrl.register({ email: USER_EMAIL, password: SAMPLE_PASSWORD, confirm: SAMPLE_PASSWORD, terms: true });
  ctrl.navigate('login');
  ctrl.navigate('verify');
  assert.equal((await ctrl.enterIfVerified()).kind, 'mode');
  assert.equal(auth.calls.some(([n]) => n === 'signInWithPassword'), false);
});

test('beta fix 28/10: the verify step stays far below the sign-in rate limit (30 per 5 minutes)', async () => {
  const auth = fakeAuth();
  auth.signInWithPassword = async (x) => { auth.calls.push(['signInWithPassword', x]); return { data: { session: null }, error: { code: 'email_not_confirmed' } }; };
  const ctrl = S31.createController({ auth });
  ctrl.navigate('signup');
  await ctrl.register({ email: USER_EMAIL, password: SAMPLE_PASSWORD, confirm: SAMPLE_PASSWORD, terms: true });
  const tries = () => auth.calls.filter(([n]) => n === 'signInWithPassword').length;
  let t = 0;
  assert.equal((await ctrl.enterIfVerified(t)).kind, 'not_yet');
  assert.equal((await ctrl.enterIfVerified(t + 5000)).kind, 'wait', 'a focus right after a try waits');
  assert.equal(tries(), 1);
  // Ten minutes of tries every second: never more than one per 15 s, at most 12 in all.
  for (t = 1000; t <= 600000; t += 1000) await ctrl.enterIfVerified(t);
  assert.ok(tries() <= 12, `${tries()} tries`);
  assert.equal((await ctrl.enterIfVerified(t + 60000)).kind, 'wait', 'then it stops: «Torna all\u2019accesso» still works');
});

// Patch 1.7.2 (17/12/2026): the recovery link must ask for the new password, and a link
// that no longer works must say so, never open the account in silence.
const at = (href) => new URL(href);
test('1.7.2: a recovery link is recognised from the URL alone, before supabase-js reads it', () => {
  assert.equal(S31.isRecoveryRedirect(at('https://app.uscouple.app/#access_token=a&refresh_token=b&type=recovery')), true, 'implicit flow');
  assert.equal(S31.isRecoveryRedirect(at('https://app.uscouple.app/?code=abc&type=recovery')), true, 'query');
  assert.equal(S31.isRecoveryRedirect(at('https://app.uscouple.app/#access_token=a&type=signup')), false);
  assert.equal(S31.isRecoveryRedirect(at('https://app.uscouple.app/#access_token=a&type=recoveryX')), false);
  assert.equal(S31.isRecoveryRedirect(at('https://app.uscouple.app/#invito=ABC')), false);
  assert.equal(S31.isRecoveryRedirect(null), false);
});

test('1.7.2: an email link that no longer works is recognised (expired or already used)', () => {
  assert.equal(S31.authLinkError(at('https://app.uscouple.app/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')), 'otp_expired');
  assert.equal(S31.authLinkError(at('https://app.uscouple.app/?error=server_error&error_description=x')), 'server_error');
  assert.equal(S31.authLinkError(at('https://app.uscouple.app/#access_token=a&type=recovery')), '');
  assert.equal(S31.authLinkError(at('https://app.uscouple.app/?error=1')), '', 'an error needs Supabase\u2019s description or code');
  assert.equal(S31.authLinkError(null), '');
});

test('1.7.2: a link that no longer works opens «Password dimenticata» with a clear message', () => {
  const ctrl = S31.createController({ auth: fakeAuth() });
  const s = ctrl.linkExpired();
  assert.equal(s.mode, 'forgot');
  assert.equal(s.kind, 'error');
  assert.match(s.message, /link non è più valido/);
  assert.doesNotMatch(s.message, /Francesco|Beatrice/);
  ctrl.onRecoverySession();
  assert.equal(ctrl.linkExpired().mode, 'new-password', 'a recovery session in progress always wins');
});

test('1.7.2: app.js reads the link before createClient and keeps the couple closed', () => {
  const app = read('app.js');
  const flag = app.indexOf('UsPublicAuthS31?.isRecoveryRedirect?.(location)');
  const client = app.indexOf('window.supabase.createClient(SB_URL');
  assert.ok(flag > 0 && flag < client, 'the recovery link is noted before supabase-js consumes it');
  const linkError = app.indexOf('UsPublicAuthS31?.authLinkError?.(location)');
  assert.ok(linkError > 0 && linkError < client, 'the expired link is noted before supabase-js reads it');
  const init = app.slice(app.indexOf('async function initCloud(){'));
  assert.ok(init.indexOf('usRecoveryRedirect') < init.indexOf('sb.auth.getSession()'), 'initCloud stops before restoring any session');
  assert.ok(init.indexOf('usAuthLinkError') < init.indexOf('sb.auth.getSession()'));
  assert.match(read('i18n-en.js'), /link non è più valido/, 'the message has its English');
});

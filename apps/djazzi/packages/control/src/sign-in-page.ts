// The sign-in and consent pages the OAuth server sends the app to
// (architecture §3.5 "Comptes et connexion"). Server-rendered, no framework,
// nothing loaded from elsewhere: they must work on a slow phone connection.
// Strings live in STRINGS until @djazzi/i18n exists (roadmap phase 1).

import { PASSWORD_MAX, PASSWORD_MIN } from './password-limits.js';
import { DUO_CSS, DUO_JS, duoStage } from './sign-in-duo.js';
import { FAVICON, logoTileLive, logoWord, LOGO_ALIVE_CSS, LOGO_ALIVE_JS } from './logo.js';

export interface SignInMethods {
  email: boolean;
  phone: boolean;
  social: string[];
}

type Lang = 'fr' | 'en';

const STRINGS = {
  fr: {
    title: 'Connexion à Djazzi',
    // One door for both (02/10/2026): an account is created at its first sign-in.
    heading: 'Content de vous revoir',
    lead: 'Connectez-vous, ou créez votre compte : c’est gratuit.',
    emailPlaceholder: 'nom@exemple.com',
    passwordPlaceholder: '8 caractères au moins',
    // DJAZZI(04/12/2026, maquette « Connexion Djazzi »): the D speaks for
    // the cast, warmer than the formal guide of 11/10, still with « vous ».
    // A pair is the bubble's bold line, then its plain one.
    duo: {
      hello: ['Bonjour !', 'Votre email, et je vous envoie un code.'],
      emailEmpty: ['Votre email ?', 'Je vous envoie un code dessus.'],
      noAt: ['Il manque encore le @…', 'Ajoutez le signe @ et le domaine.'],
      noEnd: ['Presque…', 'Complétez le domaine, comme .com.'],
      emailOk: 'Parfait, c’est bon pour moi.',
      thenCode: 'Je vous envoie le code ?',
      thenPassword: 'Maintenant, le mot de passe.',
      notLooking: ['Je ne regarde pas.', 'Votre mot de passe reste confidentiel.'],
      more: ['Encore $n caractère', 'Encore $n caractères'],
      atLeast: 'Huit au moins.',
      passwordOk: ['Parfait.', 'Vous pouvez vous connecter.'],
      wrongPassword: ['Ça ne correspond pas.', 'Vérifiez votre adresse et votre mot de passe.'],
      phoneEmpty: ['Votre numéro ?', 'Avec l’indicatif de votre pays.'],
      phonePrefix: ['Il manque l’indicatif.', 'Commencez par + suivi de l’indicatif.'],
      phoneOk: ['Parfait, c’est bon pour moi.', 'Je vous envoie le code par SMS ?'],
      sentEmail: ['Le code est parti…', 'Regardez vos emails, et les indésirables.'],
      sentSms: ['Le code est parti…', 'Il arrive par SMS.'],
      digits: ['Encore $n chiffre, et j’ouvre.', 'Encore $n chiffres, et j’ouvre.'],
      codeOk: ['Je vérifie…', ''],
      wrongCode: ['Hmm, ce code ne marche pas.', 'Code incorrect ou expiré. On réessaie ?'],
      forgot: ['Pas de souci.', 'Un code d’abord, puis vous choisissez votre mot de passe.'],
      choose: ['Choisissez-en un bon.', 'Huit caractères au moins, je ne regarde pas.'],
      chooseShort: ['Un peu court.', 'Saisissez au moins huit caractères.'],
      tooMany: ['Doucement.', 'Trop de tentatives : patientez une minute.'],
      failed: ['Ça n’a pas marché.', 'Vérifiez votre connexion et réessayez.'],
      done: ['Vous revoilà !', 'On y va.'],
    },
    continueWith: 'Continuer avec',
    or: 'ou',
    email: 'Adresse email',
    phone: 'Numéro de téléphone',
    phoneHint: 'Côte d’Ivoire, Burkina Faso, Bénin, Sénégal, Togo, Mali, Niger. Ailleurs, utilisez l’email.',
    sendCode: 'Recevoir un code',
    code: 'Code à 6 chiffres',
    codeTitle: 'Votre code',
    codeAuto: 'La connexion part toute seule au 6e chiffre.',
    checking: 'Connexion…',
    codeWrong: 'Code incorrect ou expiré. Tapez-le à nouveau.',
    resend: 'Renvoyer le code',
    resent: 'Un nouveau code est parti.',
    chooseToo: 'Choisir aussi un mot de passe',
    terms: 'En continuant, vous acceptez les $conditions et la $confidentialite.',
    termsLink: 'conditions d’utilisation',
    privacyLink: 'politique de confidentialité',
    codeSent: 'Si cette adresse ou ce numéro peut le recevoir, un code vient de partir. Il est valable 5 minutes.',
    signIn: 'Se connecter',
    otherMethod: 'Utiliser un autre moyen',
    password: 'Mot de passe',
    usePassword: 'Se connecter avec un mot de passe',
    useCode: 'Recevoir un code à la place',
    noPassword: 'Pas encore de mot de passe, ou oublié ?',
    choosePassword: 'Choisir un mot de passe (facultatif)',
    newPassword: 'Nouveau mot de passe',
    passwordHint: 'Pour vous connecter ensuite sans code. 8 caractères au moins.',
    shortPassword: 'Le mot de passe doit faire 8 caractères au moins.',
    badPassword: 'Adresse ou mot de passe incorrect.',
    failed: 'Ça n’a pas marché. Vérifiez et réessayez.',
    tooMany: 'Trop d’essais. Patientez une minute.',
    none: 'Aucun moyen de connexion n’est ouvert pour le moment.',
    consentTitle: 'Autoriser l’application ?',
    consentBody: 'L’application Djazzi sur cet appareil pourra agir avec votre compte : vos conversations, votre usage et vos crédits. Vous pourrez retirer cet accès depuis vos réglages.',
    allow: 'Autoriser',
    deny: 'Refuser',
    done: 'Vous êtes connecté',
    accountTitle: 'Continuer avec ce compte ?',
    accountBody: 'Vous êtes connecté en tant que',
    continueAs: 'Continuer',
    switchAccount: 'Changer de compte',
    doneBody: 'Votre compte Djazzi est prêt. Ouvrez l’application Djazzi pour continuer.',
  },
  en: {
    title: 'Sign in to Djazzi',
    heading: 'Good to see you',
    lead: 'Sign in, or create your account: it is free.',
    emailPlaceholder: 'name@example.com',
    passwordPlaceholder: '8 characters at least',
    duo: {
      hello: ['Hello 👋', 'We were waiting for you'],
      emailEmpty: ['Oh, it’s you!', 'Type away, we’re watching 👀'],
      noAt: ['Hmm, where’s the @?', 'Emails always have one, like name@example.com'],
      noEnd: ['Almost…', 'The end is missing, like .com'],
      emailOk: 'That’s a real email! ✓',
      thenCode: 'Click, we’ll send you a code ✉️',
      thenPassword: 'Password next 🔐',
      notLooking: ['We’re not looking 🙈', 'Promise, eyes closed'],
      more: ['$n more character', '$n more characters'],
      atLeast: '8 at least, keep going!',
      passwordOk: ['Perfect 👍', 'Hit Sign in 🙌'],
      wrongPassword: ['Hmm, that doesn’t match', 'Check the email, or get a code instead'],
      phoneEmpty: ['Your number?', 'With the country code, like +225 07…'],
      phonePrefix: ['The country code is missing', 'Start with +, like +226 or +225'],
      phoneOk: ['Good number ✓', 'Click, we’ll text you a code 📱'],
      sentEmail: ['Code sent ✉️', 'Check your inbox, spam included'],
      sentSms: ['Code sent 📱', 'It comes by text message'],
      digits: ['$n more digit, and I open', '$n more digits, and I open'],
      codeOk: ['Checking…', ''],
      wrongCode: ['That code doesn’t work', 'It lasts 5 minutes. Need another? Use another method.'],
      forgot: ['No worries', 'A code first, then you choose your password'],
      choose: ['Pick a good one 🔐', '8 characters at least, we’re not looking'],
      chooseShort: ['A bit short', '8 characters at least for the password'],
      tooMany: ['Easy 😅', 'Too many tries: wait a minute'],
      failed: ['That didn’t work', 'Check your connection and try again'],
      done: ['Welcome! 🎉', 'Taking you back to the app'],
    },
    continueWith: 'Continue with',
    or: 'or',
    email: 'Email address',
    phone: 'Phone number',
    phoneHint: 'Côte d’Ivoire, Burkina Faso, Benin, Senegal, Togo, Mali, Niger. Elsewhere, use email.',
    sendCode: 'Get a code',
    code: '6-digit code',
    codeTitle: 'Your code',
    codeAuto: 'You are signed in as soon as the 6th digit is in.',
    checking: 'Signing in…',
    codeWrong: 'Wrong or expired code. Type it again.',
    resend: 'Send the code again',
    resent: 'A new code is on its way.',
    chooseToo: 'Also choose a password',
    terms: 'By continuing, you accept the $conditions and the $confidentialite.',
    termsLink: 'terms of use',
    privacyLink: 'privacy policy',
    codeSent: 'If this address or number can receive it, a code is on its way. It is valid for 5 minutes.',
    signIn: 'Sign in',
    otherMethod: 'Use another method',
    password: 'Password',
    usePassword: 'Sign in with a password',
    useCode: 'Get a code instead',
    noPassword: 'No password yet, or forgot it?',
    choosePassword: 'Choose a password (optional)',
    newPassword: 'New password',
    passwordHint: 'To sign in next time without a code. 8 characters at least.',
    shortPassword: 'The password needs 8 characters at least.',
    badPassword: 'Wrong email or password.',
    failed: 'That did not work. Check and try again.',
    tooMany: 'Too many attempts. Wait a minute.',
    none: 'No sign-in method is open right now.',
    consentTitle: 'Allow the app?',
    consentBody: 'The Djazzi app on this device will act with your account: your conversations, your usage and your credits. You can remove this access from your settings.',
    allow: 'Allow',
    deny: 'Deny',
    done: 'You are signed in',
    accountTitle: 'Continue with this account?',
    accountBody: 'You are signed in as',
    continueAs: 'Continue',
    switchAccount: 'Use another account',
    doneBody: 'Your Djazzi account is ready. Open the Djazzi app to continue.',
  },
} satisfies Record<Lang, Record<string, string | Record<string, string | string[]>>>;

const PROVIDER_NAMES: Record<string, string> = { google: 'Google', apple: 'Apple', github: 'GitHub', microsoft: 'Microsoft' };

export function pickLang(acceptLanguage: string | null): Lang {
  const first = (acceptLanguage ?? '').split(',')[0]?.trim().toLowerCase() ?? '';
  return first.startsWith('en') ? 'en' : 'fr';
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// DJAZZI(04/12/2026, maquette « Connexion Djazzi »): with a stage, the page
// fills the window, the form on the left and the stage on the right; a narrow
// window or a phone puts the stage on top. The other pages keep the card.
const SPLIT_CSS = `
:root { --stage:#f5f5f7; --line:#e5e5ea; --muted:#6e6e73; --error:#d70015; }
@media (prefers-color-scheme: dark) { :root { --stage:#1c1d22; --line:#2c2e35; --error:#ff6961; } }
body.split { display:block; padding:0; background:var(--card); }
body.split main { max-width:none; min-height:100svh; border:none; border-radius:0; box-shadow:none; padding:0; gap:0; display:grid; grid-template-columns:minmax(0, 500px) 1fr; }
.pane { display:flex; flex-direction:column; gap:16px; padding:28px 56px; min-height:100svh; }
.pane .body { margin:auto 0; display:grid; gap:16px; width:100%; max-width:388px; }
.split .duo-stage { margin:14px; }
.split h1 { text-align:left; font-weight:400; font-size:34px; line-height:1.15; }
.split .lead { text-align:left; margin-top:-6px; }
.split input { border:1.5px solid var(--line); border-radius:16px; padding:14px 16px; }
.split input:focus-visible { outline:none; border-color:var(--ink); }
.split button { padding:13px 16px; border:1.5px solid var(--line); }
.split button.primary { background:var(--ink); color:var(--card); border-color:var(--ink); display:flex; align-items:center; justify-content:center; gap:10px; }
.split button.link { border:none; padding:0; }
.arrow { display:inline-grid; place-items:center; width:24px; height:24px; border-radius:50%; background:var(--card); color:var(--ink); }
.foot { font-size:12px; color:var(--muted); }
.foot a { color:inherit; }
@media (max-width:819px) {
  body.split main { grid-template-columns:1fr; grid-template-rows:auto 1fr; }
  .split .duo-stage { margin:14px 14px 0; order:-1; }
  .pane > .logo { display:none; }
  .pane { min-height:0; padding:22px; }
  .pane .body { margin:0; max-width:none; }
  .split h1 { font-size:30px; }
}
/* The code: one real field over six boxes, so the code Mail or Messages
   offers fills it in one tap (autocomplete="one-time-code"). */
.code-wrap { position:relative; }
.boxes { display:grid; grid-template-columns:repeat(6, minmax(0, 1fr)); gap:8px; }
.boxes span { height:60px; border-radius:16px; border:1.5px solid var(--line); display:grid; place-items:center; font-size:26px; font-weight:500; transition:border-color .15s; }
.boxes span.full { border-color:#c7c7cc; }
.code-wrap:focus-within .boxes span.cur { border-color:var(--ink); }
.code-wrap.err .boxes span, .code-wrap.err:focus-within .boxes span.cur { border-color:var(--error); color:var(--error); }
.code-wrap.busy .boxes span { opacity:.55; }
#code { position:absolute; inset:0; width:100%; height:100%; opacity:0; border:none; padding:0; font-size:16px; cursor:text; }
.bar { height:4px; border-radius:2px; background:var(--line); overflow:hidden; }
.bar i { display:block; height:100%; width:40%; background:var(--ink); border-radius:2px; animation:dj-work 1s ease-in-out infinite; }
@keyframes dj-work { from { transform:translateX(-100%); } to { transform:translateX(250%); } }
#code-status { font-size:13px; }
#code-status.err { color:var(--error); }
@media (prefers-reduced-motion:reduce) { .bar i { animation:none; width:100%; } }
`;

function layout(lang: Lang, title: string, nonce: string, body: string, script: string, extra: { header?: string; css?: string; js?: string; stage?: string; foot?: string } = {}): string {
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${escape(title)}</title>
<link rel="icon" href="${FAVICON}">
<style nonce="${nonce}">
/* The home page's look (01/10/2026): its font, from this origin, and the brand blue. */
@font-face { font-family:"Inter"; src:url(/assets/inter.woff2) format("woff2"); font-weight:400 800; font-display:swap; }
@font-face { font-family:"Source Serif 4"; src:url(/assets/source-serif-4.woff2) format("woff2"); font-weight:400 700; font-style:normal; font-display:swap; }
:root { --bg:#f4f6fb; --card:#ffffff; --ink:#0a0a0a; --muted:#5d6271; --line:#e1e4ec; --accent:#155eef; --on-accent:#ffffff; --error:#b42318; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root { --bg:#0b0c0f; --card:#15161b; --ink:#f5f6f8; --muted:#9a9fac; --line:#26282f; --accent:#1a6dff; --on-accent:#ffffff; --error:#f97066; color-scheme: dark; } }
* { box-sizing: border-box; }
/* .stack sets display:grid, which would beat the hidden attribute (seen 01/10/2026). */
[hidden] { display: none !important; }
body { margin:0; min-height:100svh; display:grid; place-items:center; padding:24px 16px; background:var(--bg); color:var(--ink); font:16px/1.5 "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing:antialiased; }
main { width:100%; max-width:400px; background:var(--card); border:1px solid var(--line); border-radius:22px; padding:32px 28px; box-shadow:0 30px 60px -40px rgb(10 10 10 / .35); display:grid; gap:16px; }
.logo { display:flex; align-items:center; gap:8px; font-weight:800; font-size:18px; letter-spacing:-.02em; color:var(--ink); text-decoration:none; }
h1 { margin:0; font-family:"Source Serif 4", Georgia, serif; font-weight:500; font-size:27px; letter-spacing:-.015em; line-height:1.25; text-wrap:balance; }
p { margin:0; color:var(--muted); }
form, .stack { display:grid; gap:10px; }
label { font-size:14px; color:var(--muted); }
/* 16 px at least: below it, iPhone zooms into the field. */
input { width:100%; font:inherit; font-size:16px; padding:12px 14px; border:1px solid var(--line); border-radius:12px; background:transparent; color:var(--ink); }
input:focus-visible, button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
button { font:inherit; font-weight:600; padding:12px; border-radius:999px; border:1px solid var(--line); background:transparent; color:var(--ink); cursor:pointer; }
button.primary { background:var(--accent); color:var(--on-accent); border-color:var(--accent); }
button:disabled { opacity:.6; cursor:default; }
.or { display:flex; align-items:center; gap:10px; color:var(--muted); font-size:14px; }
.or::before, .or::after { content:""; flex:1; border-top:1px solid var(--line); }
.hint { font-size:13px; }
.error { color:var(--error); font-size:14px; }
.link { border:none; padding:0; font-weight:400; text-decoration:underline; color:var(--muted); justify-self:start; }
/* The guide's error is also available to a screen reader. */
.sr { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.lead { text-align:center; margin-top:-8px; }
${extra.header ? 'h1 { text-align:center; }' : ''}
${extra.css ?? ''}
${extra.stage ? SPLIT_CSS : ''}
${LOGO_ALIVE_CSS}
</style>
</head>
<body${extra.stage ? ' class="split"' : ''}>
<main>
${extra.stage
  ? `<div class="pane"><a class="logo" href="/">${logoTileLive(26)}${logoWord(18)}</a><div class="body">${body}</div>${extra.foot ?? ''}</div>${extra.stage}`
  : `${extra.header ?? `<a class="logo" href="/">${logoTileLive(30)}${logoWord(22)}</a>`}
${body}`}
</main>
<script nonce="${nonce}">
"use strict";
${LOGO_ALIVE_JS}
// Better Auth signs the authorization request into this page's query; it
// comes back with every call so the flow resumes once the person is in.
const oauthQuery = location.search.slice(1);
// The admin console sends people here with #admin: a fragment, since the
// query is the signed authorization request and anything else in it is refused.
const forAdmin = location.hash === "#admin";
// The partner space does the same (partner-routes.ts).
const backTo = forAdmin ? "/admin" : location.hash === "#partenaire" ? "/partenaire" : null;
async function post(path, body) {
  window.duo?.wait(true);
  try {
  const res = await fetch("/auth/v1" + path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, oauth_query: oauthQuery }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error("failed"), { status: res.status });
  return data;
  } finally { window.duo?.wait(false); }
}
function follow(data) {
  if (data && typeof data.url === "string") location.assign(data.url);
}
${extra.js ?? ''}
${script}
</script>
</body>
</html>`;
}

export function signInPage(opts: { methods: SignInMethods; lang: string | null; nonce: string }): string {
  const lang = pickLang(opts.lang);
  const t = STRINGS[lang];
  const { methods } = opts;
  const social = methods.social
    .map((p) => `<button type="button" data-provider="${escape(p)}">${escape(t.continueWith)} ${escape(PROVIDER_NAMES[p] ?? p)}</button>`)
    .join('\n');
  // A password is an email's only (auth.ts passwordChoice): the phone form
  // and its separator step aside while one is typed.
  const codeForms = [
    methods.email
      ? `<form data-kind="email"><label class="sr" for="email">${escape(t.email)}</label><input id="email" name="target" type="email" autocomplete="email" inputmode="email" placeholder="${escape(t.emailPlaceholder)}" required>` +
        `<div class="stack" id="password-row" hidden><label for="password">${escape(t.password)}</label><input id="password" type="password" autocomplete="current-password" maxlength="${PASSWORD_MAX}" placeholder="${escape(t.passwordPlaceholder)}"></div></form>`
      : '',
    methods.phone
      ? `<form data-kind="phone" data-code-only><label for="phone">${escape(t.phone)}</label><input id="phone" name="target" type="tel" autocomplete="tel" inputmode="tel" placeholder="+225 07 00 00 00 00" required><p class="hint">${escape(t.phoneHint)}</p></form>`
      : '',
  ].filter(Boolean);
  const any = social || codeForms.length > 0;
  const arrow = `<span class="arrow" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 6h8M6.5 2.5 10 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
  // The mockup's order: the code first, the providers under it, the password last.
  const body = `
<h1>${escape(t.heading)}</h1>
${any ? `<p class="lead" id="lead">${escape(t.lead)}</p>` : `<p class="lead">${escape(t.none)}</p>`}
<div class="stack" id="ask">${codeForms.join(`<div class="or" data-code-only>${escape(t.or)}</div>`)}
${codeForms.length ? `<button class="primary" id="send" type="button" disabled><span id="send-label">${escape(t.sendCode)}</span>${arrow}</button>` : ''}
${social && codeForms.length ? `<div class="or">${escape(t.or)}</div>` : ''}
${social}
${methods.email ? `<button class="link" type="button" id="mode">${escape(t.usePassword)}</button>
<button class="link" type="button" id="forgot" hidden>${escape(t.noPassword)}</button>` : ''}</div>
<form id="verify" class="stack" hidden>
  <p class="lead">${escape(t.codeSent)}</p>
  <label class="sr" for="code">${escape(t.code)}</label>
  <div class="code-wrap" id="code-wrap">
    <div class="boxes" aria-hidden="true">${'<span></span>'.repeat(6)}</div>
    <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
  </div>
  <div class="bar" id="bar" hidden><i></i></div>
  <p class="hint" id="code-status">${escape(t.codeAuto)}</p>
  <button class="link" type="button" id="choose-open" hidden>${escape(t.chooseToo)}</button>
  <div class="stack" id="choose-row" hidden>
    <label for="new-password" id="choose-label">${escape(t.choosePassword)}</label>
    <input id="new-password" type="password" autocomplete="new-password" maxlength="${PASSWORD_MAX}">
    <p class="hint">${escape(t.passwordHint)}</p>
  </div>
  <button class="primary" id="check" type="submit" hidden disabled>${escape(t.signIn)}</button>
  <button class="link" type="button" id="resend">${escape(t.resend)}</button>
  <button class="link" type="button" id="back">${escape(t.otherMethod)}</button>
</form>
<p class="sr" id="error" role="alert"></p>
<div id="done" class="stack" hidden>
  <p>${escape(t.doneBody)}</p>
</div>`;
  const foot = `<p class="foot">${escape(t.terms)
    .replace('$conditions', `<a href="/conditions">${escape(t.termsLink)}</a>`)
    .replace('$confidentialite', `<a href="/confidentialite">${escape(t.privacyLink)}</a>`)}</p>`;
  const script = `
const t = ${JSON.stringify({ failed: t.failed, tooMany: t.tooMany, badPassword: t.badPassword, shortPassword: t.shortPassword, sendCode: t.sendCode, signIn: t.signIn, usePassword: t.usePassword, useCode: t.useCode, choosePassword: t.choosePassword, newPassword: t.newPassword, done: t.done, heading: t.heading, codeTitle: t.codeTitle, codeAuto: t.codeAuto, checking: t.checking, codeWrong: t.codeWrong, resent: t.resent })};
const s = ${JSON.stringify(t.duo)};
const MIN = ${PASSWORD_MIN};
// The cast (sign-in-duo.ts) presents each step and error;
// the hidden #error says it again for a screen reader.
const duo = window.duo || { say() {}, act() {}, shut() {}, watch() {}, code() {} };
const plural = (n, one, many) => (n > 1 ? many : one).replace("$n", n);
const h1 = document.querySelector("h1");
// Opened from the app, a sign-in hands back the URL that resumes the app's
// authorization. Opened alone, there is none: say it worked, instead of
// leaving the form up for a second, refused, try (seen 01/10/2026).
function finish(data) {
  duo.act("hop");
  duo.code(null);
  duo.say(s.done[0], s.done[1]);
  if (data && typeof data.url === "string") return setTimeout(() => follow(data), 900);
  // Opened by the admin console (/admin): back to it once signed in.
  if (backTo) return setTimeout(() => location.assign(backTo), 600);
  h1.textContent = t.done;
  for (const el of document.querySelectorAll(".pane .body > :not(h1):not(#done)")) el.hidden = true;
  document.getElementById("done").hidden = false;
}
const error = document.getElementById("error");
// A refusal: the guide says what to do, with a shake of the head.
function fail(e, line) {
  const said = line || (e && e.status === 429 ? s.tooMany : s.failed);
  error.textContent = said.join(" ");
  duo.act("shake");
  duo.say(said[0], said[1], { err: true });
}
for (const b of document.querySelectorAll("[data-provider]")) {
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { follow(await post("/sign-in/social", { provider: b.dataset.provider, callbackURL: backTo ?? "/auth/v1/sign-in" })); }
    catch (e) { fail(e); b.disabled = false; }
  });
}
let target = null;
const send = document.getElementById("send");
const sendLabel = document.getElementById("send-label");
const verify = document.getElementById("verify");
const emailInput = document.getElementById("email");
const phoneInput = document.getElementById("phone");
const passwordInput = document.getElementById("password");
const chooseRow = document.getElementById("choose-row");
const chooseOpen = document.getElementById("choose-open");
const newPassword = document.getElementById("new-password");
const codeInput = document.getElementById("code");
const codeWrap = document.getElementById("code-wrap");
const boxes = [...codeWrap.querySelectorAll(".boxes span")];
const bar = document.getElementById("bar");
const codeStatus = document.getElementById("code-status");
const check = document.getElementById("check");
// "code": a code by email or SMS. "password": email and password.
// mustChoose: the person asked to (re)set a password, the code step requires one.
let mode = "code";
let mustChoose = false;
let signedIn = null;
let busy = false;
const emailOk = (v) => /^[^\\s@]+@[^\\s@]+\\.[a-z]{2,}$/i.test(v);
const phoneOk = (v) => /^\\+[1-9][\\d\\s.-]{7,18}$/.test(v);
function ready() {
  if (!send) return;
  const email = emailInput ? emailInput.value.trim() : "";
  const phone = phoneInput && mode === "code" ? phoneInput.value.trim() : "";
  send.disabled = mode === "password"
    ? !(emailOk(email) && passwordInput.value.length >= MIN)
    : !(emailOk(email) || phoneOk(phone));
}
function onEmail() {
  const v = emailInput.value.trim();
  duo.watch(emailInput);
  if (!v) duo.say(s.emailEmpty[0], s.emailEmpty[1]);
  else if (!v.includes("@")) duo.say(s.noAt[0], s.noAt[1]);
  else if (!emailOk(v)) duo.say(s.noEnd[0], s.noEnd[1]);
  else duo.say(s.emailOk, mode === "password" ? s.thenPassword : s.thenCode);
  ready();
}
function onPassword() {
  const v = passwordInput.value;
  if (!v) duo.say(s.notLooking[0], s.notLooking[1]);
  else if (v.length < MIN) duo.say(plural(MIN - v.length, s.more[0], s.more[1]), s.atLeast);
  else duo.say(s.passwordOk[0], s.passwordOk[1]);
  ready();
}
function onPhone() {
  const v = phoneInput.value.trim();
  duo.watch(phoneInput);
  if (!v) duo.say(s.phoneEmpty[0], s.phoneEmpty[1]);
  else if (!v.startsWith("+")) duo.say(s.phonePrefix[0], s.phonePrefix[1]);
  else if (phoneOk(v)) duo.say(s.phoneOk[0], s.phoneOk[1]);
  ready();
}
if (emailInput) { emailInput.addEventListener("focus", onEmail); emailInput.addEventListener("input", onEmail); }
if (phoneInput) { phoneInput.addEventListener("focus", onPhone); phoneInput.addEventListener("input", onPhone); }
if (passwordInput) {
  passwordInput.addEventListener("focus", () => { duo.shut(true); onPassword(); });
  passwordInput.addEventListener("blur", () => duo.shut(false));
  passwordInput.addEventListener("input", onPassword);
}
function setMode(next) {
  mode = next;
  error.textContent = "";
  for (const el of document.querySelectorAll("[data-code-only]")) el.hidden = mode === "password";
  document.getElementById("password-row").hidden = mode !== "password";
  document.getElementById("forgot").hidden = mode !== "password";
  document.getElementById("mode").textContent = mode === "password" ? t.useCode : t.usePassword;
  sendLabel.textContent = mode === "password" ? t.signIn : t.sendCode;
  (mode === "password" && emailOk(emailInput.value.trim()) ? passwordInput : emailInput).focus();
  ready();
}
async function signInWithPassword() {
  const email = emailInput.value.trim();
  if (!emailOk(email) || passwordInput.value.length < MIN) return;
  send.disabled = true;
  try { finish(await post("/sign-in/email", { email, password: passwordInput.value })); }
  catch (e) { fail(e, e && e.status === 401 ? s.wrongPassword : null); ready(); }
}
// The boxes show the one real field; the pips under the D count along.
function render() {
  const v = codeInput.value;
  boxes.forEach((b, i) => {
    b.textContent = v[i] || "";
    b.classList.toggle("full", i < v.length);
    b.classList.toggle("cur", i === Math.min(v.length, 5));
  });
  duo.code(v.length);
}
function codeState(text, state) {
  codeStatus.textContent = text;
  codeStatus.classList.toggle("err", state === "err");
  codeWrap.classList.toggle("err", state === "err");
  codeWrap.classList.toggle("busy", state === "busy");
  bar.hidden = state !== "busy";
}
// DJAZZI(04/12/2026): the code signs in at its 6th digit, with no button
// (the founder's ask). A password being chosen keeps the button: it is typed
// after the code, so the code must wait for it.
function choosing() { return chooseRow && !chooseRow.hidden; }
function showChoose(on) {
  if (!chooseRow) return;
  chooseRow.hidden = !on;
  check.hidden = !on;
  chooseOpen.hidden = on || target.kind !== "email";
  newPassword.required = on && mustChoose;
  document.getElementById("choose-label").textContent = mustChoose ? t.newPassword : t.choosePassword;
  codeStatus.textContent = on ? "" : t.codeAuto;
  check.disabled = codeInput.value.length !== 6;
}
async function sendCode() {
  if (target.kind === "email") await post("/email-otp/send-verification-otp", { email: target.id, type: "sign-in" });
  else await post("/phone-number/send-otp", { phoneNumber: target.id });
}
async function ask() {
  error.textContent = "";
  if (mode === "password") return signInWithPassword();
  const filled = [...document.querySelectorAll("form[data-kind]")].find((f) => !f.hidden && f.elements.target.value.trim());
  if (!filled) return;
  const id = filled.elements.target.value.trim();
  target = { kind: filled.dataset.kind, id: filled.dataset.kind === "phone" ? id.replace(/[\\s.-]/g, "") : id };
  send.disabled = true;
  try {
    await sendCode();
    document.getElementById("ask").hidden = true;
    h1.textContent = t.codeTitle;
    document.getElementById("lead").hidden = true;
    verify.hidden = false;
    codeInput.value = "";
    codeState(t.codeAuto);
    // With an email, the code step may set a password too: optional, or
    // required when that is what the person came for.
    showChoose(target.kind === "email" && mustChoose);
    render();
    codeInput.focus();
    duo.watch(codeWrap);
    duo.act("hop");
    const sent = target.kind === "email" ? s.sentEmail : s.sentSms;
    duo.say(sent[0], sent[1]);
  } catch (e) { fail(e); }
  ready();
}
if (send) send.addEventListener("click", ask);
for (const f of document.querySelectorAll("form[data-kind]")) f.addEventListener("submit", (e) => { e.preventDefault(); ask(); });
// Two fields and no submit button: the browser would not send on Enter.
for (const el of [emailInput, phoneInput, passwordInput]) if (el) el.addEventListener("keydown", (e) => { if (e.key === "Enter" && !send.disabled) { e.preventDefault(); ask(); } });
if (document.getElementById("mode")) {
  document.getElementById("mode").addEventListener("click", () => { mustChoose = false; setMode(mode === "password" ? "code" : "password"); });
  document.getElementById("forgot").addEventListener("click", () => {
    mustChoose = true;
    setMode("code");
    duo.say(s.forgot[0], s.forgot[1]);
    if (emailOk(emailInput.value.trim())) ask();
  });
}
codeInput.addEventListener("input", () => {
  codeInput.value = codeInput.value.replace(/\\D/g, "").slice(0, 6);
  codeState(choosing() ? "" : t.codeAuto);
  render();
  duo.watch(codeWrap);
  const left = 6 - codeInput.value.length;
  check.disabled = left > 0;
  if (left > 0) duo.say(plural(left, s.digits[0], s.digits[1]), "");
  else if (choosing()) duo.say(s.choose[0], s.choose[1]);
  else verify.requestSubmit ? verify.requestSubmit() : verify.dispatchEvent(new Event("submit", { cancelable: true }));
});
if (chooseOpen) chooseOpen.addEventListener("click", () => { showChoose(true); newPassword.focus(); });
if (newPassword) {
  newPassword.addEventListener("focus", () => { duo.shut(true); duo.say(s.choose[0], s.choose[1]); });
  newPassword.addEventListener("blur", () => duo.shut(false));
}
verify.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy || codeInput.value.length !== 6) return;
  error.textContent = "";
  const code = codeInput.value;
  const chosen = target.kind === "email" && choosing() ? newPassword.value : "";
  if (chosen && chosen.length < MIN) return fail(null, s.chooseShort);
  busy = true;
  check.disabled = true;
  codeState(t.checking, "busy");
  duo.say(s.codeOk[0], s.codeOk[1]);
  try {
    // Signed in once: a password that failed to save is retried, not the code.
    try {
      signedIn = signedIn || (target.kind === "email"
        ? await post("/sign-in/email-otp", { email: target.id, otp: code })
        : await post("/phone-number/verify", { phoneNumber: target.id, code }));
    } catch (err) { throw Object.assign(err, { wrongCode: err.status >= 400 && err.status < 429 }); }
    if (chosen) await post("/password/choose", { password: chosen });
    codeState("");
    finish(signedIn);
  } catch (err) {
    const wrong = err && err.wrongCode;
    fail(err, wrong ? s.wrongCode : null);
    const said = wrong ? null : (err && err.status === 429 ? s.tooMany : s.failed);
    codeState(wrong ? t.codeWrong : said.join(" "), "err");
    // Selected: the next digit typed replaces the wrong code.
    codeInput.focus();
    codeInput.select();
    check.disabled = false;
  } finally { busy = false; }
});
document.getElementById("resend").addEventListener("click", async () => {
  try {
    await sendCode();
    codeInput.value = "";
    render();
    codeState(t.resent);
    codeInput.focus();
    const sent = target.kind === "email" ? s.sentEmail : s.sentSms;
    duo.say(sent[0], sent[1]);
  } catch (e) { fail(e); }
});
document.getElementById("back").addEventListener("click", () => {
  verify.hidden = true;
  mustChoose = false;
  signedIn = null;
  h1.textContent = t.heading;
  document.getElementById("lead").hidden = false;
  duo.code(null);
  document.getElementById("ask").hidden = false;
  if (emailInput) emailInput.focus();
});
setTimeout(() => duo.say(s.hello[0], s.hello[1]), 500);`;
  return layout(lang, t.title, opts.nonce, body, script, { css: DUO_CSS, js: DUO_JS, stage: duoStage(), foot });
}

/**
 * Shown when the app asks to sign in while this browser already holds a
 * session (03/10/2026): before, the app was signed in to that account
 * without a word, and nobody could pick another one.
 */
export function selectAccountPage(opts: { who: string; lang: string | null; nonce: string }): string {
  const lang = pickLang(opts.lang);
  const t = STRINGS[lang];
  const body = `
<h1>${escape(t.accountTitle)}</h1>
<p>${escape(t.accountBody)} <strong>${escape(opts.who)}</strong></p>
<div class="stack">
  <button class="primary" id="continue" type="button">${escape(t.continueAs)}</button>
  <button id="switch" type="button">${escape(t.switchAccount)}</button>
</div>
<p class="error" id="error" role="alert" hidden></p>`;
  const script = `
const error = document.getElementById("error");
const failed = () => { error.textContent = ${JSON.stringify(t.failed)}; error.hidden = false; };
document.getElementById("continue").addEventListener("click", async () => {
  try { follow(await post("/oauth2/continue", { selected: true })); } catch { failed(); }
});
// Signed out, then the sign-in page with the same signed request: the app
// gets whichever account signs in there.
document.getElementById("switch").addEventListener("click", async () => {
  try {
    const res = await fetch("/auth/v1/sign-out", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" });
    if (!res.ok) throw new Error("failed");
    location.assign("/auth/v1/sign-in?" + oauthQuery);
  } catch { failed(); }
});`;
  return layout(lang, t.accountTitle, opts.nonce, body, script);
}

export function consentPage(opts: { lang: string | null; nonce: string }): string {
  const lang = pickLang(opts.lang);
  const t = STRINGS[lang];
  const body = `
<h1>${escape(t.consentTitle)}</h1>
<p>${escape(t.consentBody)}</p>
<div class="stack">
  <button class="primary" id="allow" type="button">${escape(t.allow)}</button>
  <button id="deny" type="button">${escape(t.deny)}</button>
</div>
<p class="error" id="error" role="alert" hidden></p>`;
  const script = `
const error = document.getElementById("error");
for (const [id, accept] of [["allow", true], ["deny", false]]) {
  document.getElementById(id).addEventListener("click", async () => {
    try { follow(await post("/oauth2/consent", { accept })); }
    catch { error.textContent = ${JSON.stringify(t.failed)}; error.hidden = false; }
  });
}`;
  return layout(lang, t.consentTitle, opts.nonce, body, script);
}

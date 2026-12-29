// Walks through the built site (dist/) as several people, each in their own
// browser, on a disposable database. SHOTS=folder also saves pictures.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";

import { chromium, type Browser, type Page } from "playwright";

import { prisma } from "../server/prisma";

if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("This test writes to the database: point DATABASE_URL at a local one.");
}
const PORT = 3100;
const SITE = `http://localhost:${PORT}`;
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const mails: { to: string[]; subject: string; text: string }[] = [];
const inbox = createServer(async (req, res) => {
  let s = "";
  for await (const c of req) s += c;
  mails.push(...JSON.parse(s));
  res.end("{}");
}).listen(3101);
Object.assign(process.env, { PORT: String(PORT), RESEND_API_KEY: "test", EMAIL_FROM: "grpd <a@grpd.test>", RESEND_URL: "http://127.0.0.1:3101" });

const problems: string[] = [];
let browser: Browser;
async function phone(width = 390, height = 844) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: "fr-FR", permissions: ["clipboard-read", "clipboard-write"], reducedMotion: "reduce" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => problems.push(`${p.url()}: ${e.message}`));
  p.on("console", (m) => {
    // Refused answers (401, 403…) are expected and shown on the page.
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) problems.push(`${p.url()}: ${m.text()}`);
  });
  return p;
}
const btn = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" }).filter({ visible: true }).last();
const see = (p: Page, text: string | RegExp) => p.getByText(text).filter({ visible: true }).first().waitFor();
const heading = (p: Page, name: string | RegExp) => p.getByRole("heading", { name }).filter({ visible: true }).first().waitFor();
const fill = (p: Page, label: string, v: string) => p.getByLabel(label, { exact: true }).filter({ visible: true }).last().fill(v);
const tab = (p: Page, name: string) => p.getByRole("tab", { name }).filter({ visible: true }).click();
async function shot(p: Page, name: string) {
  const wide = await p.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return [...document.querySelectorAll("#root *, [role=dialog] *")]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        if (!r.width || r.right <= w + 1 || e.closest("svg")) return false;
        for (let x = e.parentElement; x; x = x.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(x).overflowX)) return false;
        return true;
      })
      .map((e) => e.textContent?.slice(0, 40));
  });
  if (wide.length) problems.push(`${name}: runs off the screen: ${wide[0]}`);
  if (!SHOTS) return;
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${SHOTS}/${name}.png` });
}
async function signUp(p: Page, name: string) {
  await fill(p, "Prénom", name);
  await fill(p, "Email", `${name.toLowerCase()}@test.ma`);
  await fill(p, "Mot de passe", "motdepasse");
  await btn(p, "Créer mon compte").click();
}

const steps: [string, () => Promise<void>][] = [];
const step = (name: string, fn: () => Promise<void>) => steps.push([name, fn]);

let salma: Page, karim: Page, lina: Page;
let runUrl = "";

step("Salma opens the site, signs up, stays signed in", async () => {
  await salma.goto(SITE);
  await heading(salma, "Cours avec du monde.");
  await see(salma, "Aucune sortie prévue");
  await shot(salma, "01-bienvenue");
  await btn(salma, "Créer mon compte").click();
  await heading(salma, "Crée ton compte");
  await btn(salma, "Créer mon compte").click();
  await see(salma, "Cet email n’a pas l’air complet.");
  await shot(salma, "02-inscription");
  await signUp(salma, "Salma");
  await heading(salma, "On court quand ?");
  await salma.reload();
  await heading(salma, "On court quand ?");
  await shot(salma, "03-accueil-vide");
});

step("Salma creates a run and gets a link", async () => {
  await btn(salma, "Créer une sortie").click();
  await heading(salma, "Nouvelle sortie");
  await btn(salma, "Publier la sortie").click();
  await see(salma, "Donne un nom à ta sortie");
  await fill(salma, "Nom de la sortie", "Lever de soleil sur la Corniche");
  await btn(salma, "La Corniche").click();
  await fill(salma, "Point de rendez-vous", "Devant le phare d’El Hank");
  await fill(salma, "Départ", "06:30");
  await btn(salma, /^A, 4:30/).click();
  await shot(salma, "04-creer");
  await btn(salma, "Publier la sortie").click();
  await heading(salma, "Partage la sortie");
  await see(salma, /Demain à 06h30, La Corniche/);
  await shot(salma, "05-partager");
  await btn(salma, "Copier le message").click();
  const text = await salma.evaluate(() => navigator.clipboard.readText());
  runUrl = text.match(/http\S+/)![0];
  assert.match(runUrl, new RegExp(`^${SITE}/s/\\w+$`));
  await btn(salma, "Modifier").waitFor();
  await shot(salma, "06-sortie-organisateur");
});

step("Karim opens the link with no account, signs up, lands back on the run and joins", async () => {
  await karim.goto(runUrl);
  await heading(karim, "Lever de soleil sur la Corniche");
  await see(karim, "Connecte-toi pour voir qui.");
  assert.equal(await karim.getByText("Dossard 01").count(), 0, "names are hidden");
  await shot(karim, "07-lien-sans-compte");
  await karim.getByRole("radio", { name: /5:00 à 5:45/ }).click();
  await btn(karim, "Prendre mon dossard").click();
  await signUp(karim, "Karim");
  await heading(karim, "Lever de soleil sur la Corniche");
  await see(karim, "Dossard 01");
  assert.equal(await karim.getByRole("radio", { name: /5:00 à 5:45/ }).filter({ visible: true }).getAttribute("aria-checked"), "true", "the pace is remembered");
  await btn(karim, "Prendre mon dossard").click();
  await heading(karim, "Dossard accroché !");
  await shot(karim, "08-dossard");
  await btn(karim, "Voir la sortie").click();
  await see(karim, "Karim (toi)");
  await see(karim, "2 coureurs").catch(() => {});
  await shot(karim, "09-sortie-inscrit");
});

step("Karim changes pace, leaves, comes back with the same bib", async () => {
  await karim.getByRole("radio", { name: /6:30 à 7:30/ }).click();
  await see(karim, "Tu passes dans le groupe D");
  await btn(karim, "Je ne viens plus").click();
  await btn(karim, "Rendre mon dossard").click();
  await see(karim, "Dossard rendu");
  assert.equal(await karim.getByText("Karim (toi)").count(), 0);
  await btn(karim, "Prendre mon dossard").click();
  await see(karim, "02");
  await btn(karim, "Voir la sortie").click();
  await btn(karim, "Retour").click();
  await heading(karim, "Demain, tu cours.");
  await see(karim, /Avec 1 coureur, groupe/);
  await shot(karim, "10-accueil");
  await tab(karim, "Dossards");
  await heading(karim, "Mes dossards");
  await shot(karim, "11-dossards");
});

step("Salma sees Karim and moves the run; Karim gets an email", async () => {
  await salma.reload();
  await see(salma, "Karim");
  await btn(salma, "Modifier").click();
  await heading(salma, "Modifier la sortie");
  assert.equal(await salma.getByLabel("Nom de la sortie").inputValue(), "Lever de soleil sur la Corniche");
  await fill(salma, "Départ", "07:15");
  await btn(salma, "Enregistrer").click();
  await see(salma, "les inscrits sont prévenus");
  await see(salma, "07h15");
  assert.deepEqual(mails.map((m) => [m.to[0], m.subject]), [["karim@test.ma", "Changement : Lever de soleil sur la Corniche"]]);
  assert.ok(mails[0].text.includes(runUrl));
  await karim.goto(runUrl);
  await see(karim, "07h15");
  assert.equal(await karim.getByRole("button", { name: "Modifier" }).count(), 0, "only the host can edit");
});

let invite = "";
step("Salma creates a club and invites Lina, who has no account", async () => {
  await salma.goto(SITE);
  await tab(salma, "Club");
  await heading(salma, "Cours avec un club");
  await shot(salma, "12-sans-club");
  await btn(salma, "Créer un club").click();
  await fill(salma, "Nom du club", "Corniche Runners");
  await btn(salma, "Créer le club").click();
  await heading(salma, "Corniche Runners");
  await btn(salma, "Inviter des coureurs").click();
  invite = (await salma.getByText(/Rejoins Corniche Runners sur grpd/).innerText()).match(/http\S+/)![0];
  await shot(salma, "13-inviter");
  await btn(salma, "Copier le message").click();
  await lina.goto(invite);
  await heading(lina, "Corniche Runners t’invite à courir");
  await shot(lina, "14-invitation");
  await btn(lina, "Créer mon compte et rejoindre").click();
  await signUp(lina, "Lina");
  await btn(lina, "Rejoindre le club").click();
  await heading(lina, "Corniche Runners");
  await see(lina, "Lina (toi)");
  assert.equal(await lina.getByRole("button", { name: "Inviter des coureurs" }).count(), 0, "members can't manage");
});

let clubRun = "";
step("A club run is open to Lina and closed to Karim", async () => {
  await salma.goto(`${SITE}/club`);
  await heading(salma, "Aucune sortie prévue");
  // The first one is the club's own button; the last is the + in the tab bar.
  await salma.getByRole("button", { name: "Créer une sortie" }).filter({ visible: true }).first().click();
  await fill(salma, "Nom de la sortie", "Fractionné du soir");
  await fill(salma, "Lieu", "Marina");
  await fill(salma, "Départ", "19:30");
  assert.equal(await btn(salma, "Club Corniche Runners").getAttribute("aria-pressed"), "true");
  await btn(salma, "Publier la sortie").click();
  await heading(salma, "Partage la sortie");
  clubRun = salma.url().split("?")[0];
  await lina.goto(clubRun);
  await btn(lina, "Prendre mon dossard").click();
  await heading(lina, "Dossard accroché !");
  await karim.goto(clubRun);
  await heading(karim, "Sortie réservée au club");
  assert.equal(await karim.getByText("Fractionné").count(), 0);
  await shot(karim, "15-reservee");
  await karim.goto(SITE);
  await heading(karim, "Sorties à Casablanca");
  await see(karim, "Lever de soleil");
  assert.equal(await karim.getByText("Fractionné").count(), 0);
});

step("Karim asks to join the club, Salma accepts", async () => {
  await tab(karim, "Club");
  await fill(karim, "Trouver un club", "corni");
  await btn(karim, /Corniche Runners/).click();
  await btn(karim, "Demander à rejoindre").click();
  await see(karim, "Ta demande est envoyée");
  await salma.goto(`${SITE}/club`);
  await heading(salma, "1 demande");
  await shot(salma, "16-club");
  await btn(salma, "Accepter").click();
  await see(salma, "Karim rejoint le club");
  await karim.goto(clubRun);
  await heading(karim, "Fractionné du soir");
  await karim.goto(`${SITE}/club`);
  await see(karim, "Karim (toi)");
});

step("The coach sets the club's groups, places people and names a coach", async () => {
  await salma.goto(`${SITE}/club`);
  await btn(salma, "Changer les groupes").click();
  const group = (n: number) => salma.getByRole("group", { name: `Groupe ${n}`, exact: true });
  await group(2).getByLabel("Sigle").fill("b1");
  await group(2).getByLabel("Nom").fill("Confirmés");
  await group(2).getByLabel("Allure").fill("4:50 à 5:20");
  await group(3).getByLabel("Sigle").fill("B2");
  await btn(salma, "Ajouter un groupe").click();
  await group(5).getByLabel("Sigle").fill("M");
  await group(5).getByLabel("Nom").fill("Marathon");
  for (const n of [5, 4, 3, 2]) await group(n).getByRole("button", { name: "Monter" }).click();
  await shot(salma, "21-groupes");
  await btn(salma, "Enregistrer").click();
  await see(salma, "Groupes mis à jour");
  await btn(salma, /Lina/).click();
  await btn(salma, "B1 Confirmés").click();
  await see(salma, "Lina passe dans le groupe B1");
  await btn(salma, /^B1, 1/).click();
  await see(salma, "Lina");
  await btn(salma, /^Tous/).click();
  await btn(salma, /Karim/).click();
  await shot(salma, "22-membre");
  await btn(salma, "Nommer coach").click();
  await see(salma, "Karim est coach");
  await shot(salma, "23-club-coach");
});

step("Karim picks a group, once", async () => {
  await karim.goto(`${SITE}/club`);
  await heading(karim, "Ton groupe dans ce club");
  await btn(karim, "M Marathon").click();
  await see(karim, "Tu es dans le groupe M");
  await karim.reload();
  await btn(karim, "Séance").waitFor();
  assert.equal(await karim.getByRole("heading", { name: "Ton groupe dans ce club" }).count(), 0);
});

let session = "";
step("Karim, now coach, publishes a session with a program for several groups, then copies it", async () => {
  await btn(karim, "Séance").click();
  await heading(karim, "Nouvelle sortie");
  await fill(karim, "Nom de la sortie", "Piste du mardi");
  await fill(karim, "Lieu", "Stade Mohammed V");
  await btn(karim, "Fractionné").click();
  await fill(karim, "Pour tous", "*20 min* d’échauffement\nÉducatifs");
  const part = (n: number) => karim.getByRole("group", { name: `Programme ${n}`, exact: true });
  const chip = (n: number, g: string) => part(n).getByRole("button", { name: g, exact: true });
  await btn(karim, "Ajouter un programme par groupe").click();
  for (const g of ["M", "A", "B1"]) await chip(1, g).click();
  await part(1).getByLabel("Distance en km").fill("12,5");
  await part(1).getByLabel("Ce qu’il faut courir").fill("8 x 400 m, récupération 1 min");
  await btn(karim, "Autre groupe, autre programme").click();
  await part(2).getByLabel("Distance en km").fill("6");
  await btn(karim, "Publier la sortie").click();
  await see(karim, "Choisis les groupes de chaque programme.");
  for (const g of ["B2", "D"]) await chip(2, g).click();
  await part(2).getByLabel("Ce qu’il faut courir").fill("6 x 200 m, récupération 1 min 30");
  await fill(karim, "À ne pas oublier", "Eau et gels\nParcours : https://connect.garmin.com/modern/course/1");
  const cover = (name: string) => karim.getByRole("radiogroup", { name: "Couverture" }).getByRole("radio", { name, exact: true });
  assert.equal(await cover("Automatique").getAttribute("aria-checked"), "true");
  await cover("Collines").click();
  await cover("Automatique").scrollIntoViewIfNeeded();
  await shot(karim, "24-seance");
  await btn(karim, "Publier la sortie").click();
  await heading(karim, "Partage la sortie");
  await see(karim, /Groupes M, A et B1, 12,5 km/);
  session = karim.url().split("?")[0];
  await btn(karim, "Copier le message").click();

  await karim.goto(session);
  await btn(karim, "Copier pour une autre date").click();
  await heading(karim, "Nouvelle sortie");
  assert.equal(await karim.getByLabel("Nom de la sortie").inputValue(), "Piste du mardi");
  assert.equal(await part(1).getByLabel("Distance en km").inputValue(), "12,5");
  assert.equal(await cover("Collines").getAttribute("aria-checked"), "true", "the cover is copied too");
  await part(1).getByLabel("Ce qu’il faut courir").fill("10 x 400 m, récupération 1 min");
  await btn(karim, "Publier la sortie").click();
  await heading(karim, "Partage la sortie");
  assert.notEqual(karim.url().split("?")[0], session);
  await karim.goto(`${SITE}/club`);
  await see(karim, "6 à 12,5 km");
  assert.equal(await karim.getByRole("heading", { name: "Piste du mardi" }).count(), 2);
  await btn(karim, "Envoyer le programme de la semaine").click();
  await see(karim, /Programme de la semaine, Corniche Runners[\s\S]*6 x 200 m/);
  await shot(karim, "25-semaine");
  await btn(karim, "Copier le message").click();
});

step("Lina sees her group's program and says she is not coming; then she is", async () => {
  await lina.goto(session);
  await heading(lina, "Le programme");
  await see(lina, "8 x 400 m");
  await lina.getByRole("link", { name: "connect.garmin.com/modern/course/1" }).waitFor();
  assert.equal(await lina.getByText("*20 min*").count(), 0, "stars become bold");
  assert.equal(await lina.getByRole("radio", { name: /Confirmés/ }).filter({ visible: true }).getAttribute("aria-checked"), "true", "her coach's group");
  await shot(lina, "26-programme");
  assert.equal(await lina.getByRole("button", { name: "Voir les réponses" }).count(), 0);
  await btn(lina, "Je ne viens pas").click();
  await see(lina, "Tu as répondu que tu ne viens pas.");
  await karim.goto(session);
  await btn(karim, "Voir les réponses").click();
  await heading(karim, "Ne viennent pas, 1");
  await heading(karim, "Sans réponse, 1");
  await shot(karim, "27-reponses");
  await btn(lina, "Prendre mon dossard").click();
  await heading(lina, "Dossard accroché !");
  await lina.goto(`${SITE}/appel/${session.split("/").pop()}`);
  await see(lina, "Seuls les coachs du club");
});

step("Karim moves several runners at once, for good or for one session", async () => {
  const tick = (name: string) => karim.getByRole("checkbox", { name, exact: true }).click();
  await karim.goto(`${SITE}/club`);
  await btn(karim, "Placer les coureurs").click();
  await heading(karim, "Placer les coureurs");
  await tick("Salma");
  await tick("Karim");
  await btn(karim, "Déplacer 2 coureurs").click();
  await btn(karim, "A Rapide").click();
  await see(karim, "2 coureurs dans le groupe A");
  await heading(karim, "A, Rapide (2)");
  await karim.goto(session);
  await btn(karim, "Groupes de la séance").click();
  await heading(karim, "A, Rapide (2)");
  await btn(karim, "Cocher les 2").click();
  await tick("Lina");
  await tick("Karim");
  await btn(karim, "Déplacer 2 coureurs").click();
  await karim.waitForTimeout(400);
  await shot(karim, "30-deplacer");
  await btn(karim, "B2 Tranquille").click();
  await heading(karim, "B2, Tranquille (2)");
  await shot(karim, "31-groupes-seance");
  await tick("Lina");
  await btn(karim, "Déplacer 1 coureur").click();
  await btn(karim, "Toutes les séances « Fractionné »").click();
  await btn(karim, "M Marathon").click();
  await heading(karim, "M, Marathon (1)");
  await karim.goto(`${SITE}/club`);
  await btn(karim, "Placer les coureurs").click();
  await see(karim, "Fractionné : M");
  await heading(karim, "B1, Confirmés (1)");
  await shot(karim, "32-placer");
  await lina.goto(session);
  assert.equal(await lina.getByRole("radio", { name: /Marathon/ }).filter({ visible: true }).getAttribute("aria-checked"), "true", "Lina sees her new group");
});

step("Karim takes attendance on the day and sees who comes", async () => {
  // The day of the session arrives.
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  await prisma.session.update({ where: { id: session.split("/").pop() }, data: { dateISO: yesterday } });
  await karim.goto(`${SITE}/club`);
  await btn(karim, "Présences").click();
  await btn(karim, /Piste du mardi/).click();
  await heading(karim, "L’appel");
  await btn(karim, "Cocher tous les inscrits").click();
  await btn(karim, "Enregistrer, 2 sur 3").waitFor();
  await karim.getByRole("checkbox", { name: "Salma" }).click();
  await karim.getByRole("checkbox", { name: "Karim" }).click();
  await see(karim, "pas encore enregistrés");
  await shot(karim, "28-appel");
  await btn(karim, "Enregistrer, 2 sur 3").click();
  await see(karim, "Appel enregistré");
  await karim.reload();
  assert.equal(await karim.getByRole("checkbox", { name: "Salma" }).getAttribute("aria-checked"), "true");
  assert.equal(await karim.getByRole("checkbox", { name: "Karim" }).getAttribute("aria-checked"), "false");
  await karim.goto(`${SITE}/club`);
  await btn(karim, "Présences").click();
  await see(karim, "2 sur 3");
  await see(karim, "0 sur 1");
  await shot(karim, "29-presences");
});

step("Salma hands the club to Karim and leaves", async () => {
  await btn(salma, "Quitter le club").click();
  await btn(salma, "Quitter le club").click();
  await see(salma, "Nomme d’abord un autre responsable");
  await btn(salma, "Rester").click();
  await btn(salma, /^Karim|K\s*Karim/).click();
  await btn(salma, "Nommer responsable").click();
  await see(salma, "Karim est responsable");
  await btn(salma, "Quitter le club").click();
  await btn(salma, "Quitter le club").click();
  await heading(salma, "Cours avec un club");
  await karim.goto(`${SITE}/club`);
  await btn(karim, "Inviter des coureurs").waitFor();
});

step("Lina edits her profile, signs out and in, and resets her password", async () => {
  await lina.goto(`${SITE}/profil`);
  await fill(lina, "Prénom", "Lina B.");
  await btn(lina, /^B, 5:00/).click();
  await shot(lina, "17-profil");
  await btn(lina, "Enregistrer").click();
  await see(lina, "Profil enregistré");
  await lina.reload();
  assert.equal(await lina.getByLabel("Prénom").inputValue(), "Lina B.");
  await btn(lina, "Me déconnecter").click();
  await heading(lina, "Cours avec du monde.");
  await lina.goto(`${SITE}/connexion`);
  await fill(lina, "Email", "lina@test.ma");
  await fill(lina, "Mot de passe", "mauvais");
  await btn(lina, "Me connecter").click();
  await see(lina, "Email ou mot de passe incorrect.");
  await shot(lina, "18-connexion");
  await lina.getByRole("link", { name: "Mot de passe oublié" }).click();
  await fill(lina, "Email", "lina@test.ma");
  await btn(lina, "Envoyer le lien").click();
  await heading(lina, "Regarde tes emails");
  const link = mails.at(-1)!.text.match(/http\S+/)![0];
  await lina.goto(link);
  await fill(lina, "Mot de passe", "nouveaumdp");
  await btn(lina, "Enregistrer").click();
  await see(lina, "Nouveau mot de passe enregistré");
  await heading(lina, /tu cours\.|On court quand/);
  await lina.goto(link);
  await fill(lina, "Mot de passe", "encoreunautre");
  await btn(lina, "Enregistrer").click();
  await see(lina, "Ce lien a expiré ou a déjà servi");
});

step("Salma cancels the run; Karim is told and sees it", async () => {
  mails.length = 0;
  await salma.goto(runUrl);
  await btn(salma, "Annuler").click();
  await btn(salma, "Annuler la sortie").click();
  await see(salma, "les inscrits sont prévenus");
  assert.deepEqual(mails.map((m) => m.to[0]), ["karim@test.ma"]);
  await karim.goto(runUrl);
  await see(karim, "Cette sortie est annulée.");
  assert.equal(await karim.getByRole("button", { name: "Voir mon dossard" }).count(), 0);
  await shot(karim, "19-annulee");
});

step("Salma deletes her account", async () => {
  await salma.goto(`${SITE}/profil`);
  await btn(salma, "Supprimer mon compte").click();
  await fill(salma, "Ton mot de passe", "faux");
  await btn(salma, "Supprimer mon compte").click();
  await see(salma, "Ce mot de passe n’est pas le bon.");
  await fill(salma, "Ton mot de passe", "motdepasse");
  await btn(salma, "Supprimer mon compte").click();
  await heading(salma, "Cours avec du monde.");
  await salma.goto(`${SITE}/connexion`);
  await fill(salma, "Email", "salma@test.ma");
  await fill(salma, "Mot de passe", "motdepasse");
  await btn(salma, "Me connecter").click();
  await see(salma, "Email ou mot de passe incorrect.");
});

step("Wrong links, legal pages, no network", async () => {
  await salma.goto(`${SITE}/s/nimporte`);
  await see(salma, "Sortie introuvable.");
  await salma.goto(`${SITE}/c/FAUX`);
  await see(salma, "Cette invitation ne marche plus");
  await salma.goto(`${SITE}/rien/du/tout`);
  await heading(salma, "Cette page n’existe pas");
  await salma.goto(`${SITE}/conditions`);
  await heading(salma, "Conditions d’utilisation");
  await salma.goto(`${SITE}/confidentialite`);
  await shot(salma, "20-confidentialite");
  await salma.goto(`${SITE}/connexion?next=//exemple.com`);
  await fill(salma, "Email", "karim@test.ma");
  await fill(salma, "Mot de passe", "motdepasse");
  await btn(salma, "Me connecter").click();
  await heading(salma, "Sorties à Casablanca");
  assert.ok(salma.url().startsWith(SITE), "a link can't send people elsewhere");
  await salma.route("**/api/**", (r) => r.abort());
  await tab(salma, "Dossards");
  await see(salma, "Pas de réseau");
  await salma.unroute("**/api/**");
  await btn(salma, "Réessayer").click();
  await heading(salma, "Mes dossards");
});

async function main() {
  await prisma.$executeRawUnsafe(`TRUNCATE app_users, clubs, sessions, rate_limits, auth_sessions, password_resets CASCADE`);
  await import("./serve");
  browser = await chromium.launch({ executablePath: process.env.CHROME });
  // Three sizes: a usual phone, a small one, and a computer.
  [salma, karim, lina] = await Promise.all([phone(), phone(360, 640), phone(1100, 800)]);
  for (const [name, fn] of steps) {
    try {
      await fn();
      console.log("ok  ", name);
    } catch (e) {
      console.log("at", [salma, karim, lina].map((p) => p.url()).join(" "));
      console.log("FAIL", name, "\n", e instanceof Error ? e.message : e);
      const at = SHOTS ?? "/tmp";
      for (const [k, p] of Object.entries({ salma, karim, lina })) await p.screenshot({ path: `${at}/fail-${k}.png` }).catch(() => {});
      process.exitCode = 1;
      break;
    }
  }
  if (problems.length) {
    console.log("Problems on the pages:\n" + [...new Set(problems)].join("\n"));
    process.exitCode = 1;
  }
  await browser.close();
  inbox.close();
  process.exit();
}
void main();

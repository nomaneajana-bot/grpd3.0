import { Legal } from "@/src/Legal";

export default function Privacy() {
  return (
    <Legal
      title="Confidentialité"
      parts={[
        ["Ce qu’on enregistre", ["Ton email, ton prénom, ta ville et ton allure habituelle. Ton mot de passe est gardé sous une forme illisible.", "Les sorties que tu crées ou rejoins, tes numéros de dossard et tes clubs."]],
        [
          "Qui voit quoi",
          [
            "Les personnes connectées voient ton prénom et ton groupe d’allure sur les sorties que tu rejoins. Les sorties d’un club ne sont visibles que par ses membres.",
            "Quelqu’un qui ouvre un lien sans être connecté voit la sortie, le prénom de l’organisateur et le nombre d’inscrits, pas les autres prénoms.",
            "Ton email n’est jamais montré aux autres membres.",
          ],
        ],
        ["À quoi ça sert", ["À faire marcher l’app et à te prévenir quand une sortie change ou s’annule. Pas de publicité, pas de revente, pas de suivi de ta position."]],
        ["Où sont tes données", ["Elles sont stockées chez nos hébergeurs : Vercel pour le site, Neon pour la base de données et Resend pour les emails."]],
        [
          "Tes droits",
          [
            "Tu peux corriger ton profil et supprimer ton compte depuis l’onglet Profil. La suppression efface ton email, ton profil et tes inscriptions. Les sorties que tu organisais restent, sans ton nom.",
            "La loi marocaine 09-08 te donne aussi un droit d’accès, de rectification et d’opposition.",
          ],
        ],
        ["Sur ton appareil", ["grpd garde un seul élément sur ton appareil, celui qui te laisse connecté. Il disparaît quand tu te déconnectes."]],
      ]}
    />
  );
}

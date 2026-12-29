import { Legal } from "@/src/Legal";

export default function Terms() {
  return (
    <Legal
      title="Conditions d’utilisation"
      parts={[
        ["Ce que fait grpd", ["grpd aide des coureurs à se retrouver. Les sorties sont proposées et organisées par les membres, pas par grpd. Le service est gratuit."]],
        [
          "Courir en sécurité",
          [
            "Tu décides toi-même si une sortie te convient. Vérifie que tu es en état de courir et demande un avis médical en cas de doute.",
            "Reste attentif à la circulation, à la lumière et à la météo. Chaque participant est responsable de lui-même et de son matériel.",
          ],
        ],
        [
          "Ton compte",
          ["Donne un email à toi et garde ton mot de passe secret. Un compte sert à une seule personne.", "Tu peux supprimer ton compte à tout moment depuis ton profil."],
        ],
        [
          "Les règles du groupe",
          [
            "Propose des sorties réelles, avec un lieu et une heure exacts. Préviens tôt si tu annules.",
            "Pas d’insultes, de harcèlement, de publicité ni de faux profils. Un compte qui ne respecte pas ces règles peut être fermé.",
          ],
        ],
        ["Le service", ["grpd peut évoluer ou s’interrompre. Pour un départ important, garde aussi un contact direct avec l’organisateur."]],
      ]}
    />
  );
}

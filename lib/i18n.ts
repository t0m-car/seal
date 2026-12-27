export type Lang = "en" | "fr";

// The Worker reads this cookie to pick the language of the first paint.
export const LANG_COOKIE = "lang";

export const EXPIRY_HOURS = [1, 6, 24, 72, 168] as const;

const en = {
  otherLang: "Français",
  theme: "Switch between light and dark",
  footer: {
    security: "Security",
    api: "API",
    source: "Source code",
    by: "A project by Tom Cardoen",
  },
  show: "Show",
  hide: "Hide",
  password: "Password",
  copied: "Copied",
  copyFailed: "Copying is blocked here. Select the text and copy it yourself.",
  create: {
    title: "Send a message that disappears once read",
    lead: "Share a password, a door code or a private note. It’s free, and you don’t need an account.",
    how: [
      "Write your message.",
      "Send the link to whoever you choose.",
      "The message disappears after the last view.",
    ],
    privacy:
      "Without the link, even the person who runs this site can’t read your message.",
    message: "Your message",
    placeholder: "Write your message here…",
    expires: "Expires after",
    views: "Number of views",
    viewCount: (n: number) => (n === 1 ? "1 view" : `${n} views`),
    protect: "Protect with a password",
    passwordHint: "At least 12 characters",
    submit: "Create link",
    submitting: "Creating…",
    emptyMessage: "Write a message first.",
    longMessage: "This message is too long: 65,536 characters at most.",
    shortPassword: "The password needs at least 12 characters.",
    failed:
      "The link could not be created. Check your connection and try again.",
  },
  link: {
    title: "Your link is ready",
    lead: "Share it with whoever you choose.",
    label: "Link to send",
    password:
      "Send the password separately. For example, if you email the link, text the password.",
    copy: "Copy link",
    again: "Create another message",
  },
  open: {
    loading: "Loading the message",
    title: "Someone sent you a message",
    passwordHint: "The one the sender gave you",
    submit: "Open message",
    submitting: "Opening…",
    wrongPassword:
      "That password is incorrect. Try again without closing this page.",
    failed:
      "The message could not be opened. Check your connection and try again.",
  },
  read: {
    title: "Your message",
    lead: "Copy it now if you’d like to keep it.",
    copy: "Copy message",
  },
  gone: {
    title: "This message is no longer available",
    lead: "If you still need it, ask the sender for a new link.",
  },
  incomplete: {
    title: "This link is incomplete",
    lead: "The end of it is missing. Ask the sender for the whole link.",
  },
  damaged: {
    title: "This message can’t be read",
    lead: "The link seems to be damaged. Ask the sender to send the message again.",
  },
  tooMany: "Too many requests. Try again in a minute.",
  send: "Send a message",
};

export type Messages = typeof en;

const fr: Messages = {
  otherLang: "English",
  theme: "Passer du clair au sombre",
  footer: {
    security: "Sécurité",
    api: "API",
    source: "Code source",
    by: "Un projet de Tom Cardoen",
  },
  show: "Afficher",
  hide: "Masquer",
  password: "Mot de passe",
  copied: "Copié",
  copyFailed:
    "La copie est bloquée ici. Sélectionnez le texte et copiez-le vous-même.",
  create: {
    title: "Envoyez un message qui s’efface après lecture",
    lead: "Un mot de passe, un code d’entrée ou un message privé. C’est gratuit et sans compte.",
    how: [
      "Écrivez votre message.",
      "Envoyez le lien à la personne de votre choix.",
      "Le message s’efface après la dernière lecture.",
    ],
    privacy:
      "Sans le lien, impossible de lire votre message, même pour la personne qui gère ce site.",
    message: "Votre message",
    placeholder: "Écrivez votre message ici…",
    expires: "Expire après",
    views: "Nombre de lectures",
    viewCount: (n) => (n === 1 ? "1 lecture" : `${n} lectures`),
    protect: "Protéger avec un mot de passe",
    passwordHint: "Au moins 12 caractères",
    submit: "Créer le lien",
    submitting: "Création…",
    emptyMessage: "Écrivez d’abord un message.",
    longMessage: "Ce message est trop long : 65 536 caractères au maximum.",
    shortPassword: "Le mot de passe doit contenir au moins 12 caractères.",
    failed:
      "Le lien n’a pas pu être créé. Vérifiez votre connexion et réessayez.",
  },
  link: {
    title: "Votre lien est prêt",
    lead: "Envoyez-le à la personne de votre choix.",
    label: "Lien à envoyer",
    password:
      "Envoyez le mot de passe séparément, par exemple par SMS si vous envoyez le lien par e-mail.",
    copy: "Copier le lien",
    again: "Créer un autre message",
  },
  open: {
    loading: "Chargement du message",
    title: "Vous avez reçu un message",
    passwordHint: "Celui que l’expéditeur vous a donné",
    submit: "Ouvrir le message",
    submitting: "Ouverture…",
    wrongPassword: "Mot de passe incorrect. Réessayez sans fermer cette page.",
    failed:
      "Le message n’a pas pu être ouvert. Vérifiez votre connexion et réessayez.",
  },
  read: {
    title: "Votre message",
    lead: "Copiez-le maintenant si vous souhaitez le garder.",
    copy: "Copier le message",
  },
  gone: {
    title: "Ce message n’est plus disponible",
    lead: "Si vous en avez besoin, demandez un nouveau lien à l’expéditeur.",
  },
  incomplete: {
    title: "Ce lien est incomplet",
    lead: "Il en manque la fin. Demandez à l’expéditeur de vous renvoyer le lien entier.",
  },
  damaged: {
    title: "Ce message est illisible",
    lead: "Le lien semble abîmé. Demandez à l’expéditeur de vous renvoyer le message.",
  },
  tooMany: "Trop de demandes. Réessayez dans une minute.",
  send: "Envoyer un message",
};

export const MESSAGES: Record<Lang, Messages> = { en, fr };

export function formatDuration(lang: Lang, hours: number): string {
  const [value, unit] = hours >= 24 ? [hours / 24, "day"] : [hours, "hour"];
  return new Intl.NumberFormat(lang, {
    style: "unit",
    unit,
    unitDisplay: "long",
  }).format(value);
}

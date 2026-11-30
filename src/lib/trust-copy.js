// Trust signals shared by the valuation pages (ads landing page + resources page).
// French: as approved in the 2026-11-18 handover. English: translation.
// Ratings are hard-coded on purpose (no live fetch). Update by hand when the
// Google review count changes.

// Eugenie's Google Business Profile (reviews, map, phone). Also listed in the
// structured data (schema.js: sameAs + hasMap) so Google ties the site to the profile.
export const GOOGLE_BUSINESS_URL = 'https://maps.app.goo.gl/nQU9SEV9CMiZAkYc8'
export const GOOGLE_REVIEWS_URL = GOOGLE_BUSINESS_URL

export const RATING = { value: '5,0', valueEn: '5.0', count: 8 } // Google Business Profile, 2026-11-30

export const trust = {
  brokerLine: {
    fr: "Recrue de l'année 2025 · RE/MAX Platine · FR / EN / VI",
    en: '2025 Rookie of the Year · RE/MAX Platine · FR / EN / VI',
  },
  ratingShort: { fr: `${RATING.value} · ${RATING.count} avis Google`, en: `${RATING.valueEn} · ${RATING.count} Google reviews` },
  ratingLong: { fr: `${RATING.value} sur 5 · ${RATING.count} avis Google`, en: `${RATING.valueEn} out of 5 · ${RATING.count} Google reviews` },
  starsLabel: { fr: '5 étoiles sur 5', en: '5 out of 5 stars' },
  proof: [
    { big: { fr: "Recrue de l'année 2025", en: '2025 Rookie of the Year' }, small: { fr: 'RE/MAX Platine', en: 'RE/MAX Platine' }, long: true },
    { big: { fr: '100 %', en: '100%' }, small: { fr: 'gratuit', en: 'free' } },
    { big: { fr: '24 h', en: '24 h' }, small: { fr: 'délai de réponse', en: 'response time' } },
  ],
  reviews: {
    eyebrow: { fr: 'Avis Google', en: 'Google reviews' },
    title: { fr: 'Ce que disent ses clients', en: 'What her clients say' },
    readAll: { fr: `Lire les ${RATING.count} avis sur Google →`, en: `Read all ${RATING.count} reviews on Google →` },
    // Seller reviews only: this page is for homeowners thinking of selling.
    // Both were written in English on Google; French pages show a translation
    // and say so in the caption.
    items: [
      {
        lang: 'en', // language written on Google
        featured: true, // shown beside the form on desktop
        short: {
          en: "Eugenie was fantastic from start to finish. She helped us sell our apartment in a neighborhood that wasn't easy to sell [...] Flawless service, I recommend her without hesitation!",
          fr: "Eugenie a été fantastique du début à la fin. Elle nous a aidés à vendre notre appartement dans un quartier où ce n'était pas facile de vendre [...] Un service impeccable, je la recommande sans hésitation!",
        },
        quote: {
          en: "Eugenie was fantastic from start to finish. She helped us sell our apartment in a neighborhood that wasn't easy to sell, and the whole process was smooth and transparent. She is organized, proactive, and always available, and she even helped us declutter and prepare for photos. She came with us to the notary and supported us until the very end. Flawless service, I recommend her without hesitation!",
          fr: "Eugenie a été fantastique du début à la fin. Elle nous a aidés à vendre notre appartement dans un quartier où ce n'était pas facile de vendre, et tout le processus s'est déroulé de façon fluide et transparente. Elle est organisée, proactive et toujours disponible, et elle nous a même aidés à désencombrer et à préparer les photos. Elle nous a accompagnés chez le notaire et nous a soutenus jusqu'à la toute fin. Un service impeccable, je la recommande sans hésitation!",
        },
        caption: {
          fr: "Meryll G. · Vente d'un appartement · Avis Google (traduit de l'anglais)",
          en: 'Meryll G. · Sold an apartment · Google review',
        },
      },
      {
        lang: 'en', // language written on Google
        short: {
          en: 'Eugenie helped us sell our home [...] we truly felt she had our best interests at heart.',
          fr: "Eugenie nous a aidés à vendre notre maison [...] nous avons vraiment senti qu'elle avait nos intérêts à cœur.",
        },
        quote: {
          en: "Eugenie helped us sell our home in the West Island and buy our new house in the Laurentians [...] we truly felt she had our best interests at heart. She is super organised and she does her research well before she proposes anything to us.",
          fr: "Eugenie nous a aidés à vendre notre maison dans l'Ouest-de-l'Île et à acheter notre nouvelle maison dans les Laurentides [...] nous avons vraiment senti qu'elle avait nos intérêts à cœur. Elle est super organisée et fait bien ses recherches avant de nous proposer quoi que ce soit.",
        },
        caption: {
          fr: "Maz · Vente dans l'Ouest-de-l'Île et achat dans les Laurentides · Avis Google (traduit de l'anglais)",
          en: 'Maz · Sold in the West Island and bought in the Laurentians · Google review',
        },
      },
    ],
  },
}

// Review shown beside the form on desktop
export function featuredReview() {
  return trust.reviews.items.find((r) => r.featured) || trust.reviews.items[0]
}

// Opening/closing quote marks per page language
export function quoteMarks(lang) {
  return lang === 'fr' ? ['« ', ' »'] : ['“', '”']
}

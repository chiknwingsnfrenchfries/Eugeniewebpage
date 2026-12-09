import { GOOGLE_BUSINESS_URL, RATING } from './trust-copy.js'

export const translations = {
  nav: {
    about: { en: 'About Me', fr: 'À propos' },
    reviews: { en: 'Reviews', fr: 'Avis' },
    blog: { en: 'Blog', fr: 'Blogue' },
    resources: { en: 'Client Resources', fr: 'Ressources clients' },
    contact: { en: 'Contact Me', fr: 'Me contacter' },
  },
  resourcesMenu: {
    homeValuation: { en: 'Free Home Valuation', fr: 'Estimation gratuite de votre propriété' },
    islandGuide: { en: "Island of Montreal Buyer's Guide", fr: "Guide de l'acheteur — Île de Montréal" },
    northGuide: { en: "North Shore Montreal Buyer's Guide", fr: "Guide de l'acheteur — Rive-Nord" },
    southGuide: { en: "South Shore Montreal Buyer's Guide", fr: "Guide de l'acheteur — Rive-Sud" },
    quiz: { en: 'Neighbourhood Fit Quiz', fr: 'Quiz de compatibilité de quartier' },
    buyerGuide: { en: "The Buyer's Guide", fr: "Le guide de l'acheteur" },
  },
  hero: {
    eyebrow: { en: 'Residential Real Estate Agent · Greater Montreal', fr: 'Courtière immobilière résidentielle · Grand Montréal' },
    title1: { en: 'Find the home', fr: 'Trouvez la maison' },
    title2: { en: 'that ', fr: 'qui vous ' },
    titleEm: { en: 'truly fits', fr: 'correspond vraiment' },
    title3: { en: ' your life.', fr: '.' },
    sub: {
      en: "Whether you're buying, selling, or simply curious about where to start — I'm here to listen, understand, and guide you every step of the way across Greater Montreal.",
      fr: 'Que vous souhaitiez acheter, vendre ou simplement savoir par où commencer, je suis là pour vous écouter, vous comprendre et vous guider à chaque étape dans le Grand Montréal.',
    },
    cta1: { en: "Let's connect", fr: 'Prenons contact' },
    cta2: { en: 'About me', fr: 'À propos de moi' },
    badge1title: { en: 'South Shore', fr: 'Rive-Sud' },
    badge1sub: { en: 'Brossard · Greenfield Park', fr: 'Brossard · Greenfield Park' },
    badge2title: { en: 'RE/MAX', fr: 'RE/MAX' },
    badge2sub: { en: 'Greater Montreal', fr: 'Grand Montréal' },
  },
  services: {
    label: { en: 'What I do', fr: 'Ce que je fais' },
    title: { en: 'My Services', fr: 'Mes services' },
    items: [
      {
        title: { en: 'Buyer Representation', fr: "Représentation de l'acheteur" },
        body: {
          en: 'From arranging showings to handling negotiations, I make sure you secure the best price and terms — coordinating with lenders, inspectors, and notaries every step of the way.',
          fr: "De l'organisation des visites à la gestion des négociations, je veille à ce que vous obteniez le meilleur prix et les meilleures conditions, en coordonnant avec les prêteurs, inspecteurs et notaires.",
        },
      },
      {
        title: { en: 'Real Estate Advisory', fr: 'Conseil immobilier' },
        body: {
          en: "With access to the latest tools and market insights, I provide a personalized service tailored to your unique needs — whether you're a first-time buyer or a seasoned investor.",
          fr: 'Avec accès aux derniers outils et aux données du marché, je vous offre un service personnalisé adapté à vos besoins, que vous soyez premier acheteur ou investisseur expérimenté.',
        },
      },
      {
        title: { en: 'Seller Representation', fr: 'Représentation du vendeur' },
        body: {
          en: 'I conduct a Comparative Market Analysis to set a competitive listing price, assist with staging, and guide you through every step — paperwork, negotiations, and closing.',
          fr: 'Je réalise une analyse comparative de marché pour fixer un prix compétitif, vous aide avec la mise en scène et vous accompagne à chaque étape : paperasse, négociations et clôture.',
        },
      },
      {
        title: { en: 'Appraisals', fr: 'Évaluations' },
        body: {
          en: 'As a qualified real estate agent, I prepare accurate and detailed property appraisals — comprehensive reports that reflect current market values and inform your decisions.',
          fr: 'En tant que courtière qualifiée, je prépare des évaluations immobilières précises et détaillées, des rapports complets qui reflètent les valeurs actuelles du marché.',
        },
      },
      {
        title: { en: 'Rental Services', fr: 'Services locatifs' },
        body: {
          en: 'I assist landlords in finding tenants, conducting background checks, and setting rental prices. I also help tenants find suitable properties and understand their rights.',
          fr: "J'aide les propriétaires à trouver des locataires, effectuer des vérifications et fixer les loyers. J'aide aussi les locataires à trouver un logement et à comprendre leurs droits.",
        },
      },
      {
        title: { en: 'Construction Expertise', fr: 'Expertise en construction' },
        body: {
          en: 'My extensive construction background — including coordinating a full house-lifting and foundation relocation — means I spot what others miss: structural issues, renovation costs, and costly surprises.',
          fr: "Mon expérience approfondie en construction, notamment la coordination d'un soulèvement de maison et d'un déplacement de fondation, me permet de repérer ce que les autres manquent.",
        },
      },
    ],
  },
  testimonials: {
    label: { en: 'What Clients Are Saying', fr: 'Ce que disent les clients' },
    title1: { en: 'Real stories,', fr: 'De vraies histoires,' },
    title2: { en: 'real results.', fr: 'de vrais résultats.' },
    readAll: { en: `Read all ${RATING.count} reviews on Google →`, fr: `Lire les ${RATING.count} avis sur Google →` },
    // Real Google reviews (Google Business Profile, November 2026). writtenIn is the
    // language the client wrote in; the other language is a translation and says so.
    items: [
      {
        writtenIn: 'en',
        quote: {
          en: "Eugénie was fantastic from start to finish. She helped us sell our apartment in a neighborhood that wasn't easy to sell, and the whole process was smooth and transparent. She is organized, proactive, and always available, and she even helped us declutter and prepare for photos. She came with us to the notary and supported us until the very end. Flawless service, I recommend her without hesitation!",
          fr: "Eugénie a été fantastique du début à la fin. Elle nous a aidés à vendre notre appartement dans un quartier où ce n'était pas facile de vendre, et tout le processus s'est déroulé de façon fluide et transparente. Elle est organisée, proactive et toujours disponible, et elle nous a même aidés à désencombrer et à préparer les photos. Elle nous a accompagnés chez le notaire et nous a soutenus jusqu'à la toute fin. Un service impeccable, je la recommande sans hésitation!",
        },
        name: 'Meryll Gauriot',
        role: { en: 'Sold an apartment', fr: "Vente d'un appartement" },
      },
      {
        writtenIn: 'en',
        quote: {
          en: "Eugénie helped us sell our home in the West Island and buy our new house in the Laurentians, and we couldn't be happier with the outcome. The best part of working with Eugénie is that, for the first time dealing with a real estate agent, we truly felt she had our best interests at heart. She gives 100% of her attention to her clients' needs. She is super organised and she does her research well before she proposes anything to us. If you need a trustworthy, dedicated real estate broker in the West Island or the Laurentians, reach out to Eugénie.",
          fr: "Eugénie nous a aidés à vendre notre maison dans l'Ouest-de-l'Île et à acheter notre nouvelle maison dans les Laurentides, et nous ne pourrions pas être plus heureux du résultat. Le plus beau, c'est que pour la première fois avec un courtier immobilier, nous avons vraiment senti qu'elle avait nos intérêts à cœur. Elle accorde 100 % de son attention aux besoins de ses clients. Elle est super organisée et fait bien ses recherches avant de nous proposer quoi que ce soit. Si vous cherchez une courtière fiable et dévouée dans l'Ouest-de-l'Île ou les Laurentides, contactez Eugénie.",
        },
        name: 'Maz',
        role: { en: 'Sold in the West Island, bought in the Laurentians', fr: "Vente dans l'Ouest-de-l'Île, achat dans les Laurentides" },
      },
      {
        writtenIn: 'fr',
        quote: {
          en: "Thank you so much for everything, Eugénie 🫶 🥹 Eugénie guided us through a big life project: buying our first property!! We couldn't have hoped for a better first experience: a warm, caring person, available at all times, a good listener, who never put any pressure on us, but who is also extremely competent!! Someone experienced who knows everything there is to know about the technical side of properties and renovations, who has the right contacts, and who will do anything to help us. Thank you so much once again. On top of that she's really friendly, which made the transaction even more enjoyable 🙌",
          fr: "Merciii pour tout Eugénie 🫶 🥹 Eugénie nous a accompagné à travers notre projet de vie, acquérir notre première propriété !! Nous n'aurions pu espérer mieux comme première expérience avec une personne humaine, disponible en tout temps, à l'écoute, qui ne nous a jamais mis de pression, mais qui est aussi extrêmement compétente !! Quelqu'un d'expérience qui connaît très bien tout ce qu'il a à savoir au niveau technique des propriétés/rénovations, qui a les bons contacts, et qui est prêt à tout pour nous aider, merciii tellement encore une fois, en plus d'être bien sympathique, la transaction fut encore plus agréable 🙌",
        },
        name: 'Olivier Gagnon',
        role: { en: 'Bought a first home', fr: "Achat d'une première propriété" },
      },
    ],
    source: { en: 'Google review', fr: 'Avis Google' },
    translated: { en: 'translated from French', fr: "traduit de l'anglais" },
  },
  newsletter: {
    title: { en: 'Stay in the loop.', fr: 'Restez informé.' },
    sub: {
      en: 'Market insights, neighbourhood guides, and buying tips — straight to your inbox.',
      fr: "Analyses du marché, guides de quartier et conseils d'achat directement dans votre boîte mail.",
    },
    placeholder: { en: 'Your email address', fr: 'Votre adresse courriel' },
    btn: { en: 'Subscribe', fr: "S'abonner" },
    done: { en: "✓ You're subscribed — welcome aboard!", fr: '✓ Vous êtes abonné — bienvenue !' },
  },
  blog: {
    label: { en: 'My Blog', fr: 'Mon blogue' },
    title1: { en: 'Neighbourhood', fr: 'Guides de quartier' },
    title2: { en: 'guides & insights.', fr: 'et analyses.' },
    readAll: { en: 'Read my blog →', fr: 'Lire mon blogue →' },
    readMore: { en: 'Continue reading →', fr: 'Lire la suite →' },
    posts: [
      {
        date: { en: 'June 2026', fr: 'Juin 2026' },
        tag: { en: 'Neighbourhood', fr: 'Quartier' },
        title: { en: 'Discover: Greenfield Park', fr: 'À la découverte : Greenfield Park' },
        excerpt: {
          en: "One of the South Shore's most established communities — here's what makes Greenfield Park special for families and first-time buyers.",
          fr: "L'une des communautés les plus établies de la Rive-Sud — voici ce qui rend Greenfield Park si spécial pour les familles et les premiers acheteurs.",
        },
      },
      {
        date: { en: 'May 2026', fr: 'Mai 2026' },
        tag: { en: 'Neighbourhood', fr: 'Quartier' },
        title: { en: 'Brossard: A City on the Rise', fr: 'Brossard : une ville en plein essor' },
        excerpt: {
          en: 'From the new REM stations to thriving commercial corridors, Brossard is attracting buyers from across the island.',
          fr: "Des nouvelles stations du REM aux corridors commerciaux dynamiques, Brossard attire les acheteurs de partout sur l'île.",
        },
      },
      {
        date: { en: 'April 2026', fr: 'Avril 2026' },
        tag: { en: 'Buying Tips', fr: "Conseils d'achat" },
        title: { en: '5 Things I Look For at Every Showing', fr: '5 choses que je vérifie à chaque visite' },
        excerpt: {
          en: "With a construction background most agents don't have, here are the red flags I check at every property visit.",
          fr: "Avec une expérience en construction que la plupart des agents n'ont pas, voici les signaux d'alarme que je vérifie à chaque visite.",
        },
      },
    ],
  },
  blogPage: {
    label: { en: 'My Blog', fr: 'Mon blogue' },
    title1: { en: 'Neighbourhood walkthroughs', fr: 'Visites de quartiers' },
    title2: { en: '& real estate insights.', fr: 'et analyses immobilières.' },
    posts: [
      {
        date: { en: 'June 2026', fr: 'Juin 2026' },
        tag: { en: 'Neighbourhood', fr: 'Quartier' },
        title: { en: 'Discover: Greenfield Park', fr: 'À la découverte : Greenfield Park' },
        excerpt: {
          en: "One of the South Shore's most established communities — here's what makes Greenfield Park special for families and first-time buyers.",
          fr: "L'une des communautés les plus établies de la Rive-Sud — voici ce qui rend Greenfield Park si spécial pour les familles et les premiers acheteurs.",
        },
      },
      {
        date: { en: 'May 2026', fr: 'Mai 2026' },
        tag: { en: 'Neighbourhood', fr: 'Quartier' },
        title: { en: 'Brossard: A City on the Rise', fr: 'Brossard : une ville en plein essor' },
        excerpt: {
          en: "From the new REM stations to thriving commercial corridors, Brossard is attracting buyers from across the island — and here's why.",
          fr: "Des nouvelles stations du REM aux corridors commerciaux dynamiques, Brossard attire les acheteurs de partout sur l'île.",
        },
      },
      {
        date: { en: 'April 2026', fr: 'Avril 2026' },
        tag: { en: 'Buying Tips', fr: "Conseils d'achat" },
        title: { en: '5 Things I Look For at Every Showing', fr: '5 choses que je vérifie à chaque visite' },
        excerpt: {
          en: "With a construction background most agents don't have, here are the structural red flags I check at every property visit.",
          fr: "Avec une expérience en construction que la plupart des agents n'ont pas, voici les signaux d'alarme structuraux que je vérifie à chaque visite.",
        },
      },
      {
        date: { en: 'March 2026', fr: 'Mars 2026' },
        tag: { en: 'Neighbourhood', fr: 'Quartier' },
        title: { en: 'Longueuil: More Than a Suburb', fr: "Longueuil : bien plus qu'une banlieue" },
        excerpt: {
          en: "Parks, bike paths, cultural venues, and easy island access via metro — Longueuil has quietly become one of Greater Montreal's most livable cities.",
          fr: "Parcs, pistes cyclables, lieux culturels et accès facile à l'île par métro — Longueuil est devenue l'une des villes les plus agréables à vivre du Grand Montréal.",
        },
      },
      {
        date: { en: 'February 2026', fr: 'Février 2026' },
        tag: { en: 'Market', fr: 'Marché' },
        title: { en: 'South Shore Market Update: 2026', fr: 'Bilan du marché Rive-Sud : 2026' },
        excerpt: {
          en: 'Inventory levels, price trends, days on market — a plain-language update on what buyers and sellers are facing right now on the South Shore.',
          fr: "Niveaux d'inventaire, tendances des prix, délais de vente — un bilan clair de ce que vivent acheteurs et vendeurs sur la Rive-Sud.",
        },
      },
      {
        date: { en: 'January 2026', fr: 'Janvier 2026' },
        tag: { en: 'Neighbourhood', fr: 'Quartier' },
        title: { en: 'Discover: Le Plateau Mont-Royal', fr: 'À la découverte : Le Plateau Mont-Royal' },
        excerpt: {
          en: "Plateau Mont-Royal is one of Montreal's most iconic and vibrant neighbourhoods, known for its colourful architecture and café culture.",
          fr: "Le Plateau Mont-Royal est l'un des quartiers les plus emblématiques de Montréal, reconnu pour son architecture colorée et sa culture de café.",
        },
      },
    ],
  },
  resources: {
    label: { en: 'Client Resources', fr: 'Ressources clients' },
    title1: { en: 'Everything you need', fr: "Tout ce qu'il vous faut" },
    title2: { en: 'to make a great decision.', fr: 'pour prendre la bonne décision.' },
    items: [
      {
        tag: { en: 'For Sellers', fr: 'Pour vendeurs' },
        title: { en: 'Free Home Valuation', fr: 'Estimation gratuite de votre propriété' },
        body: {
          en: 'What is your house or condo worth today? Get a free market value estimate within 24 hours, with no obligation.',
          fr: "Combien vaut votre maison ou votre condo aujourd'hui? Recevez une estimation gratuite de sa valeur marchande en 24 heures, sans engagement.",
        },
        cta: { en: 'Request my estimate', fr: 'Demander mon estimation' },
        href: null,
        page: 'home-valuation',
      },
      {
        tag: { en: 'Buyer Guide', fr: "Guide de l'acheteur" },
        title: { en: "Island of Montreal Buyer's Guide", fr: "Guide de l'acheteur — Île de Montréal" },
        body: {
          en: 'A focused guide to buying on the Island of Montreal — neighbourhoods, transit, pricing trends, and what to expect at every step.',
          fr: "Un guide ciblé pour acheter sur l'île de Montréal — quartiers, transport, tendances de prix et déroulement du processus.",
        },
        cta: { en: 'Coming soon', fr: 'Bientôt disponible' },
        href: null,
        page: 'guide-island',
      },
      {
        tag: { en: 'Buyer Guide', fr: "Guide de l'acheteur" },
        title: { en: "North Shore Montreal Buyer's Guide", fr: "Guide de l'acheteur — Rive-Nord" },
        body: {
          en: 'Everything to know about buying on the North Shore — Laval and surrounding areas, school zones, and commute considerations.',
          fr: "Tout savoir sur l'achat sur la Rive-Nord — Laval et ses environs, zones scolaires et considérations de transport.",
        },
        cta: { en: 'Coming soon', fr: 'Bientôt disponible' },
        href: null,
        page: 'guide-north',
      },
      {
        tag: { en: 'Buyer Guide', fr: "Guide de l'acheteur" },
        title: { en: "South Shore Montreal Buyer's Guide", fr: "Guide de l'acheteur — Rive-Sud" },
        body: {
          en: 'In-depth coverage of the South Shore — Brossard, Greenfield Park, Longueuil, St-Lambert — pricing, amenities, and lifestyle fit.',
          fr: 'Couverture détaillée de la Rive-Sud — Brossard, Greenfield Park, Longueuil, St-Lambert — prix, commodités et style de vie.',
        },
        cta: { en: 'Coming soon', fr: 'Bientôt disponible' },
        href: null,
        page: 'guide-south',
      },
      {
        tag: { en: 'Interactive Quiz', fr: 'Quiz interactif' },
        title: { en: 'Neighbourhood Fit Quiz', fr: 'Quiz de compatibilité de quartier' },
        body: {
          en: 'Answer a few questions and discover which Montreal-area neighbourhoods actually match your lifestyle.',
          fr: 'Répondez à quelques questions et découvrez les quartiers du Grand Montréal qui correspondent vraiment à votre style de vie.',
        },
        cta: { en: 'Take the quiz', fr: 'Faire le quiz' },
        href: 'https://quiz.eugeniedo.com',
        highlight: true,
      },
      {
        tag: { en: 'For Buyers', fr: 'Pour acheteurs' },
        title: { en: "The Buyer's Guide", fr: "Le guide de l'acheteur" },
        body: {
          en: 'A complete step-by-step walkthrough of the purchase process in Quebec — from pre-approval to notary signing — plus a buyer readiness assessment.',
          fr: "Un guide complet et détaillé du processus d'achat au Québec, de la pré-approbation à la signature chez le notaire, avec une évaluation de préparation à l'achat.",
        },
        cta: { en: 'Coming soon', fr: 'Bientôt disponible' },
        href: null,
        page: 'guide-buyer',
      },
    ],
  },
  guidePage: {
    label: { en: 'Client Resources', fr: 'Ressources clients' },
    backToResources: { en: '← All resources', fr: '← Toutes les ressources' },
    comingSoonTitle: { en: 'This guide is coming soon.', fr: 'Ce guide arrive bientôt.' },
    comingSoonBody: {
      en: "I'm putting together something genuinely useful here, not just a placeholder. In the meantime, reach out and I'll walk you through it personally.",
      fr: 'Je prépare quelque chose de vraiment utile, pas juste un espace réservé. En attendant, contactez-moi et je vous guiderai personnellement.',
    },
    cta: { en: 'Contact me instead', fr: 'Me contacter directement' },
    guides: {
      'guide-island': { title: { en: 'Island of Montreal', fr: 'Île de Montréal' }, sub: { en: "Buyer's Guide", fr: "Guide de l'acheteur" } },
      'guide-north': { title: { en: 'North Shore Montreal', fr: 'Rive-Nord de Montréal' }, sub: { en: "Buyer's Guide", fr: "Guide de l'acheteur" } },
      'guide-south': { title: { en: 'South Shore Montreal', fr: 'Rive-Sud de Montréal' }, sub: { en: "Buyer's Guide", fr: "Guide de l'acheteur" } },
      'guide-buyer': {
        title: { en: "The Buyer's Guide", fr: "Le guide de l'acheteur" },
        sub: { en: 'Including a buyer readiness assessment', fr: "Incluant une évaluation de préparation à l'achat" },
      },
    },
  },
  reviewsPage: {
    label: { en: 'Reviews', fr: 'Avis' },
    title1: { en: 'What clients say', fr: 'Ce que disent' },
    title2: { en: 'after working with me.', fr: 'mes clients.' },
    seeMore: { en: 'See more reviews on Google →', fr: "Voir plus d'avis sur Google →" },
    googleUrl: GOOGLE_BUSINESS_URL,
  },
  about: {
    label: { en: 'About me', fr: 'À propos de moi' },
    title: { en: 'Building genuine connections — one home at a time.', fr: 'Bâtir de vraies relations — une maison à la fois.' },
    p1: {
      en: "If there's one thing I'm passionate about, it's building genuine connections with people. I've always believed that relationships are the foundation of everything I do. Whether you're buying your first home or exploring new investment opportunities, I'm here to listen, understand, and prioritize your unique needs.",
      fr: "Si je suis passionnée par une chose, c'est de créer de vraies connexions avec les gens. J'ai toujours cru que les relations sont au fondement de tout ce que je fais. Que vous achetiez votre première maison ou explorez de nouvelles opportunités d'investissement, je suis là pour vous écouter, vous comprendre et prioriser vos besoins.",
    },
    p2: {
      en: 'I was born in France, but it was during my studies in Montreal that I truly fell in love with this incredible city and its surroundings. The vibrant culture, diverse neighbourhoods, and stunning landscapes captured my heart — and I knew this was where I wanted to build my life.',
      fr: "Née en France, c'est lors de mes études à Montréal que je suis vraiment tombée amoureuse de cette ville incroyable. La culture vibrante, les quartiers diversifiés et les paysages magnifiques ont conquis mon cœur — et j'ai su que c'est ici que je voulais construire ma vie.",
    },
    p3: {
      en: "My passion for real estate began when I purchased my own home here in Montreal. The experience of coordinating extensive renovations gave me a deep appreciation for the process and a strong desire to help others navigate it. I understand the challenges and joys of finding and transforming a home, and I'm here to guide you every step of the way.",
      fr: "Ma passion pour l'immobilier a débuté lorsque j'ai acheté ma propre maison à Montréal. Coordonner d'importantes rénovations m'a donné une compréhension profonde du processus et un désir sincère d'aider les autres à le traverser.",
    },
    p4: {
      en: "As a realtor in the vibrant Montreal market, I bring a blend of positivity and sincerity to every interaction. My goal isn't just to help you find a property — it's to help you find the perfect home that truly fits your life. You can count on me to be honest and straightforward: I will always have your best interests at heart.",
      fr: "En tant que courtière dans le marché dynamique de Montréal, j'apporte positivité et sincérité à chaque interaction. Mon objectif n'est pas seulement de vous trouver une propriété, mais la maison qui correspond parfaitement à votre vie.",
    },
    p5: {
      en: "Partnering with a renowned agency, I'm committed to making your real estate journey as seamless as possible. I pay close attention to the details that make a difference, from coordinating with skilled photographers to ensuring your property stands out. With access to a network of talented contractors and stagers, I'm here to ensure you get the best possible return on your investment.",
      fr: "En m'associant à une agence renommée, je m'engage à rendre votre parcours immobilier aussi fluide que possible. Je prête attention aux détails qui font la différence, de la coordination avec des photographes qualifiés à la mise en valeur de votre propriété.",
    },
    factsLabel: { en: 'Agent Information', fr: 'Informations agent' },
    factsArea: { en: 'Service Areas', fr: 'Zones de service' },
    factsAreaVal: {
      en: 'Laval, Montréal, St-Lambert, Greenfield Park, Brossard, Longueuil',
      fr: 'Laval, Montréal, St-Lambert, Greenfield Park, Brossard, Longueuil',
    },
    factsSpec: { en: 'Specialties', fr: 'Spécialités' },
    factsSpecVal: {
      en: 'Property management, Real estate development, Real estate appraising, Apartment brokerage',
      fr: "Gestion immobilière, Développement immobilier, Évaluation immobilière, Courtage d'appartements",
    },
    cta: { en: "Let's connect", fr: 'Prenons contact' },
  },
  contact: {
    label: { en: 'Contact Me', fr: 'Me contacter' },
    title: { en: "Let's talk real estate.", fr: 'Parlons immobilier.' },
    sub: {
      en: "Whether you're buying, selling, or simply curious about when to start — use the form below to schedule a time to discuss real estate in the Greater Montreal Area.",
      fr: "Que vous souhaitiez acheter, vendre ou simplement savoir par où commencer, utilisez le formulaire ci-dessous pour planifier un moment pour discuter d'immobilier dans le Grand Montréal.",
    },
    roleLabel: { en: 'I am a…', fr: 'Je suis…' },
    roleOpts: {
      en: ['Select', 'Buyer', 'Seller', 'Buyer & Seller', 'Investor', 'Just exploring'],
      fr: ['Sélectionner', 'Acheteur', 'Vendeur', 'Acheteur et vendeur', 'Investisseur', 'Je me renseigne'],
    },
    firstName: { en: 'First Name', fr: 'Prénom' },
    lastName: { en: 'Last Name', fr: 'Nom de famille' },
    email: { en: 'Email', fr: 'Courriel' },
    phone: { en: 'Phone', fr: 'Téléphone' },
    message: { en: 'Message (optional)', fr: 'Message (facultatif)' },
    msgPlaceholder: { en: "Tell me a bit about what you're looking for…", fr: 'Dites-moi ce que vous recherchez…' },
    // Optional opt-in (not pre-checked). Only this checkbox sets Marketing Consent in Bigin.
    optIn: {
      en: "I'd like to receive Eugénie's market news and real estate tips.",
      fr: "J'aimerais recevoir les nouvelles du marché et les conseils immobiliers d'Eugénie.",
    },
    // Same wording as the valuation forms (src/lib/estimation-copy.js).
    notice: {
      en: 'Eugénie will contact you about your request. Your information is never sold.',
      fr: 'Eugénie vous contactera au sujet de votre demande. Vos renseignements ne sont jamais vendus.',
    },
    privacy: { en: 'Privacy policy', fr: 'Politique de confidentialité' },
    submit: { en: 'Contact Me', fr: 'Me contacter' },
    sending: { en: 'Sending…', fr: 'Envoi en cours…' },
    success: { en: "✓ Message sent! I'll be in touch very soon.", fr: '✓ Message envoyé ! Je vous contacterai très bientôt.' },
    error: {
      en: 'Something went wrong — please email me directly at contact@eugeniedo.com',
      fr: "Une erreur s'est produite — veuillez m'écrire directement à contact@eugeniedo.com",
    },
    infoTitle: { en: 'Get in touch directly.', fr: 'Contactez-moi directement.' },
    findMe: { en: 'Find me on', fr: 'Retrouvez-moi sur' },
  },
  instagram: {
    label: { en: 'Social', fr: 'Réseaux sociaux' },
    title: { en: 'Follow me on Instagram', fr: 'Suivez-moi sur Instagram' },
    handle: { en: '@eugeniedo_remax', fr: '@eugeniedo_remax' },
    also: { en: 'You can also find me on:', fr: 'Vous pouvez aussi me retrouver sur :' },
  },
  footer: {
    tagline: {
      en: 'Real estate agent for the Greater Montreal Area. Buyer-first approach, construction expertise, and a genuine commitment to your best interests.',
      fr: "Courtière immobilière pour le Grand Montréal. Approche axée sur l'acheteur, expertise en construction et engagement sincère envers vos intérêts.",
    },
    nav: { en: 'Navigate', fr: 'Navigation' },
    help: { en: 'Help', fr: 'Aide' },
    terms: { en: 'Terms & Conditions', fr: "Conditions d'utilisation" },
    privacy: { en: 'Privacy Policy', fr: 'Politique de confidentialité' },
    cookies: { en: 'Cookie preferences', fr: 'Préférences de témoins' },
    copy: { en: '© 2026 Eugénie Do · All rights reserved', fr: '© 2026 Eugénie Do · Tous droits réservés' },
    region: { en: 'RE/MAX · Greater Montreal Area', fr: 'RE/MAX · Grand Montréal' },
  },
}

export function useLang(lang) {
  return function t(obj) {
    if (!obj) return ''
    if (typeof obj === 'string') return obj
    return obj[lang] ?? obj['en'] ?? ''
  }
}

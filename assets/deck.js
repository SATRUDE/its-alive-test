/*
  The copy deck: every word on the Frankenstein & Co. site lives here.
  The builder, the live site and the robot all read this one file.
  Copy is fixed on purpose: people change how it looks, never what it says.
*/
(function () {
  var DECK = {
    repo: 'SATRUDE/its-alive-test',
    // The referee that hands out parts, one at a time (claims/worker.js).
    claims: 'https://its-alive-claims.markdiffey.workers.dev',
    site: 'https://satrude.github.io/its-alive-test/',
    // Everyone is added as a collaborator when they join (claims/worker.js /invite), so the upload page works for them.
    uploadUrl: 'https://github.com/SATRUDE/its-alive-test/upload/main/uploads',

    brand: {
      name: 'Frankenstein & Co.',
      mark: 'F&Co.',
      tagline: 'Spare parts for the modern monster',
      est: 'Est. 1818, Ingolstadt'
    },

    pages: [
      { id: 'home', name: 'Home', path: '' },
      { id: 'shop', name: 'Shop', path: 'shop/' },
      { id: 'lab', name: 'Visit the lab', path: 'lab/' }
    ],

    // Every section someone can build. `page: 'shared'` appears on every page.
    // `height` is only used for the empty placeholder on the live site.
    sections: [
      { id: 'nav', name: 'Nav', page: 'shared', height: 120, about: 'The bar at the top of every page.' },
      { id: 'hero', name: 'Hero', page: 'home', height: 460, about: 'The big welcome at the top of the home page.' },
      { id: 'product-cards', name: 'Product cards', page: 'home', height: 380, about: 'Our three bestsellers, side by side.' },
      { id: 'how-it-works', name: 'How it works', page: 'home', height: 340, about: 'Four steps from slab to stroll.' },
      { id: 'testimonial', name: 'Testimonials', page: 'home', height: 320, about: 'Happy customers, mostly human.' },
      { id: 'logo-wall', name: 'Logo wall', page: 'home', height: 240, about: 'The laboratories that trust us.' },
      { id: 'page-header', name: 'Page header', page: 'shop', height: 280, about: 'The title at the top of the shop.' },
      { id: 'product-grid', name: 'Product grid', page: 'shop', height: 560, about: 'Every part we sell.' },
      { id: 'price-table', name: 'Price table', page: 'shop', height: 440, about: 'Three plans to choose from.' },
      { id: 'lightning-calculator', name: 'Lightning calculator', page: 'shop', height: 380, about: 'How many bolts does your creature need?' },
      { id: 'basket', name: 'Basket', page: 'shop', height: 380, about: 'What you are about to buy.' },
      { id: 'map-and-hours', name: 'Map and hours', page: 'lab', height: 400, about: 'Where the lab is and when it is open.' },
      { id: 'team', name: 'Team', page: 'lab', height: 380, about: 'The night shift.' },
      { id: 'faq', name: 'FAQ', page: 'lab', height: 380, about: 'Questions, asked in the dark.' },
      { id: 'contact-form', name: 'Contact form', page: 'lab', height: 420, about: 'Write to the lab.' },
      { id: 'newsletter', name: 'Newsletter', page: 'lab', height: 260, about: 'The Galvanic Gazette.' },
      { id: 'footer', name: 'Footer', page: 'shared', height: 260, about: 'The bottom of every page.' }
    ],

    products: {
      starter: { name: 'The Starter Kit', line: 'One of everything. Some assembly required.', price: '€1,818', icon: '🧠' },
      lightning: { name: 'Lightning on Demand', line: 'Booked by the bolt. Storms not included.', price: '€121 a bolt', icon: '⚡' },
      village: { name: 'The Village Plan', line: 'Torches and pitchforks handled by our team.', price: '€49 a month', icon: '🔥' },
      hands: { name: 'A Spare Pair of Hands', line: 'Left and right. Usually.', price: '€240', icon: '🖐' },
      bolts: { name: 'Neck Bolts (set of two)', line: 'Galvanised steel. Fits most necks.', price: '€35', icon: '🔩' },
      heart: { name: 'A Heart, Still Warm', line: 'Beats like new. Mostly in time.', price: '€650', icon: '🫀' }
    },

    copy: {
      nav: {
        links: [
          { label: 'Home', go: 'home' },
          { label: 'Shop', go: 'shop' },
          { label: 'Visit the lab', go: 'lab' }
        ],
        cta: { label: 'Book a storm', go: 'shop' }
      },

      hero: {
        kicker: 'Est. 1818, Ingolstadt',
        title: 'Spare parts for the modern monster',
        lede: 'Everything you need to build a creature of your own, from hand-picked parts to lightning by the bolt. Fully tested on the night shift.',
        primary: { label: 'Shop the parts', go: 'shop' },
        secondary: { label: 'Visit the lab', go: 'lab' },
        art: '⚡',
        badge: 'New: lightning by the bolt'
      },

      'product-cards': {
        kicker: 'Bestsellers',
        title: 'Our most popular parts',
        lede: 'Hand-picked, hand-stitched, hand-delivered. Mostly hands.',
        items: ['starter', 'lightning', 'village'],
        button: 'Add to basket'
      },

      'how-it-works': {
        kicker: 'How it works',
        title: 'From slab to stroll in four steps',
        lede: 'No degree in natural philosophy needed. It helps, though.',
        steps: [
          { title: 'Pick your parts', text: 'Choose a kit or mix and match. Nobody needs to know where they came from.' },
          { title: 'Book the lightning', text: 'Pick a stormy night. We bring the bolts, you bring the nerve.' },
          { title: 'Pull the lever', text: 'Stand back. Further. A bit further.' },
          { title: 'Say the line', text: 'You know the one. Shout it with feeling.' }
        ]
      },

      testimonial: {
        kicker: 'Reviews',
        title: 'Loved by creators. Tolerated by villagers.',
        quotes: [
          { text: 'I gave it a brain and it gave me five stars.', who: 'Dr V.', where: 'Ingolstadt' },
          { text: 'Arrived in one piece. Well, several pieces, as promised.', who: 'Mary S.', where: 'Lake Geneva' },
          { text: 'Finally, someone who listens.', who: 'The Creature', where: 'The Arctic' }
        ]
      },

      'logo-wall': {
        kicker: 'Trusted by',
        title: 'Trusted by the finest laboratories',
        logos: ['Castle Dracula', 'Bolt & Brain', 'Igor Staffing', 'Moreau Island Labs', 'Jekyll Pharma', 'Villagers Union'],
        note: 'None of them have complained. Yet.'
      },

      'page-header': {
        crumbs: [{ label: 'Home', go: 'home' }, { label: 'Shop', go: 'shop' }],
        kicker: 'The shop',
        title: 'Everything a monster needs',
        lede: 'Parts, power and protection. Delivered by night, in plain packaging.',
        facts: ['Free delivery by night', 'Every part tested on the night shift', 'Bolts shipped within 24 hours']
      },

      'product-grid': {
        kicker: 'All parts',
        title: 'Pick a part, any part',
        lede: 'We had twelve. Then a supply issue. Now we have six.',
        items: ['starter', 'lightning', 'village', 'hands', 'bolts', 'heart'],
        tags: { starter: 'Bestseller', lightning: 'New', heart: 'Last one' },
        button: 'Add to basket'
      },

      'price-table': {
        kicker: 'Plans',
        title: 'Pick a plan, any plan',
        lede: 'Every plan includes one free resurrection. Terms and conditions are alive.',
        tiers: [
          { name: 'Hobbyist', price: '€19', per: 'a month', features: ['One creature', 'Two bolts a month', 'Support by owl'] },
          { name: 'Mad Scientist', price: '€99', per: 'a month', featured: 'Most popular', features: ['Up to five creatures', 'Unlimited bolts', 'The Village Plan included', 'Night-shift support'] },
          { name: 'Baron', price: '€499', per: 'a month', features: ['A castle full of creatures', 'Your own private storm', 'A dedicated Igor'] }
        ],
        button: 'Choose plan'
      },

      'lightning-calculator': {
        kicker: 'Calculator',
        title: 'How much lightning do you need?',
        lede: 'Tell us about your creature. We will do the maths, then the thunder.',
        fields: [
          { label: 'Height of creature', value: '2.4 m' },
          { label: 'Number of parts', value: '206' },
          { label: 'Mood', value: 'Brooding' }
        ],
        resultLabel: 'You need',
        result: '3 bolts',
        resultNote: 'That is 1.21 gigawatts, give or take. €363 for the storm.',
        button: 'Book these bolts'
      },

      basket: {
        kicker: 'Basket',
        title: 'Your basket',
        lede: 'Good choices. Mostly.',
        lines: [
          { name: 'The Starter Kit', qty: '1', price: '€1,818' },
          { name: 'Lightning on Demand', qty: '3', price: '€363' },
          { name: 'Neck Bolts (set of two)', qty: '1', price: '€35' }
        ],
        delivery: ['Delivery by night', 'Free'],
        total: ['Total', '€2,216'],
        button: 'Checkout, if you dare',
        small: 'No refunds after the first heartbeat.'
      },

      'map-and-hours': {
        kicker: 'Visit the lab',
        title: 'Find us at the top of the hill',
        lede: 'Follow the lightning. If it is not storming, follow the screaming.',
        address: ['Frankenstein & Co.', 'Schlossberg 1', '85049 Ingolstadt'],
        hours: [['Monday to Friday', '09:00 to 17:00'], ['Saturday', 'By moonlight'], ['Sunday', 'Closed, unless stormy']],
        pin: 'You are here (probably)'
      },

      team: {
        kicker: 'The team',
        title: 'Meet the night shift',
        lede: 'Four people, one lab, no sleep.',
        people: [
          { name: 'Victor Frankenstein', role: 'Founder and chief stitcher', bio: 'Studied in Ingolstadt. Never looked back. Should have.' },
          { name: 'Elizabeth Lavenza', role: 'Head of operations', bio: 'Keeps the lights on, and off, on cue.' },
          { name: 'Henry Clerval', role: 'Customer happiness', bio: 'Answers every letter. Even the angry ones.' },
          { name: 'Igor', role: 'Assistant', bio: 'Yes, master. (His words, not ours.)' }
        ]
      },

      faq: {
        kicker: 'FAQ',
        title: 'Questions, asked in the dark',
        items: [
          { q: 'Do the parts come with a guarantee?', a: 'Every part is guaranteed until the first heartbeat. After that, it is a relationship.' },
          { q: 'Can I book lightning for a specific night?', a: 'You can book the bolt. The storm is up to the weather.' },
          { q: 'What does the Village Plan cover?', a: 'Torches, pitchforks and angry crowds within 10 km of your castle.' },
          { q: 'Do you deliver?', a: 'By night, in plain packaging, to any castle, crypt or converted windmill.' },
          { q: 'My creature has run away. What now?', a: 'Check the Arctic first. They nearly always go north.' }
        ]
      },

      'contact-form': {
        kicker: 'Contact',
        title: 'Write to the lab',
        lede: 'We answer every letter, usually before the next full moon.',
        name: { label: 'Your name', placeholder: 'Victor' },
        email: { label: 'Email', placeholder: 'you@castle.example' },
        topic: { label: 'What is it about?', options: ['Ordering parts', 'Booking lightning', 'A creature complaint'] },
        message: { label: 'Message', placeholder: 'Tell us everything. We have seen worse.' },
        button: 'Send letter'
      },

      newsletter: {
        kicker: 'Newsletter',
        title: 'The Galvanic Gazette',
        lede: 'Storm forecasts, new parts and the occasional confession. Once a month, by lightning.',
        placeholder: 'you@castle.example',
        label: 'Email',
        button: 'Subscribe',
        small: 'Unsubscribe any time. We will understand. Eventually.'
      },

      footer: {
        columns: [
          { title: 'Shop', links: [{ label: 'The Starter Kit', go: 'shop' }, { label: 'Lightning on Demand', go: 'shop' }, { label: 'The Village Plan', go: 'shop' }] },
          { title: 'The lab', links: [{ label: 'Opening hours', go: 'lab' }, { label: 'Meet the team', go: 'lab' }, { label: 'Questions', go: 'lab' }] }
        ],
        address: ['Schlossberg 1', '85049 Ingolstadt'],
        small: '© 1818 to 2026 Frankenstein & Co. All rights reserved, some reanimated.',
        top: 'Back to top'
      }
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DECK;
  else window.DECK = DECK;
})();

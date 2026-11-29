"use strict";
/* Fallback catalogue — used ONLY in demo mode (Supabase not configured).
   When Supabase is connected, products/promos/settings come from the database.
   No accounts or orders live here: demo mode keeps them in this browser only. */
var NAYAB_SEED = {
  "products": [
    {
      "id": "p1",
      "name": "Royal Black & Gold Bridal Lehenga",
      "cat": "suits",
      "price": 24999,
      "was": 32000,
      "stock": 6,
      "rating": 5.0,
      "reviews": 23,
      "badge": "Bestseller",
      "sizes": [
        "S",
        "M",
        "L"
      ],
      "desc": "Our signature bridal — a floor-length black gown drenched in hand-worked gold zardozi, sequins and a scalloped dupatta border. Made for the day everyone remembers.",
      "img": "assets/img-9d320b1eb4c6.jpg"
    },
    {
      "id": "p2",
      "name": "Noor Embroidered 3-Piece Suit",
      "cat": "suits",
      "price": 8499,
      "was": 10999,
      "stock": 14,
      "rating": 4.9,
      "reviews": 41,
      "badge": "Sale",
      "sizes": [
        "S",
        "M",
        "L",
        "XL"
      ],
      "desc": "Soft mint lawn three-piece with floral threadwork in rose and gold, tasselled hem and a sheer embroidered dupatta. Light, graceful, unmistakably Nayab.",
      "img": "assets/img-6f2d656cdab7.jpg"
    },
    {
      "id": "p3",
      "name": "Gulbahar Grey Formal Suit",
      "cat": "suits",
      "price": 12999,
      "was": 15500,
      "stock": 9,
      "rating": 4.8,
      "reviews": 17,
      "badge": "",
      "sizes": [
        "S",
        "M",
        "L"
      ],
      "desc": "Smoky grey formal with dense gold threadwork, blush floral motifs and bead-trimmed hems — evening elegance with a pearl-drop finish.",
      "img": "assets/img-de3094a9648a.jpg"
    },
    {
      "id": "p4",
      "name": "Aqua Pearl Festive Suit",
      "cat": "suits",
      "price": 7999,
      "was": 9999,
      "stock": 11,
      "rating": 4.7,
      "reviews": 29,
      "badge": "Sale",
      "sizes": [
        "S",
        "M",
        "L",
        "XL"
      ],
      "desc": "A serene aqua three-piece with peach and silver embroidery and ornate gold cuffs on the trousers. Festive without ever trying too hard.",
      "img": "assets/img-69359f21d2ad.jpg"
    },
    {
      "id": "p5",
      "name": "Maroon Velvet Party Suit",
      "cat": "suits",
      "price": 9499,
      "was": 11999,
      "stock": 8,
      "rating": 4.8,
      "reviews": 12,
      "badge": "New",
      "sizes": [
        "S",
        "M",
        "L"
      ],
      "desc": "Deep maroon faux-georgette pant-style suit with intricate embroidery and a matching dupatta. Rich colour, richer compliments.",
      "img": "assets/img-2c755164dc00.jpg"
    },
    {
      "id": "p6",
      "name": "Golden Stiletto Heels",
      "cat": "shoes",
      "price": 4999,
      "was": 6499,
      "stock": 16,
      "rating": 4.9,
      "reviews": 36,
      "badge": "Bestseller",
      "sizes": [
        "36",
        "37",
        "38",
        "39",
        "40",
        "41"
      ],
      "desc": "Mirror-gold pointed stilettos with a cushioned insole — the pair that finishes every formal look in the collection.",
      "img": "assets/img-1e5a8a5bc384.webp"
    },
    {
      "id": "p7",
      "name": "Bridal Cream Khussa",
      "cat": "shoes",
      "price": 2499,
      "was": 3299,
      "stock": 20,
      "rating": 4.8,
      "reviews": 48,
      "badge": "",
      "sizes": [
        "36",
        "37",
        "38",
        "39",
        "40",
        "41"
      ],
      "desc": "Hand-embroidered cream khussa on soft leather with a padded sole. Traditional craft, all-day comfort.",
      "img": "assets/img-597b4810da89.webp"
    },
    {
      "id": "p8",
      "name": "Magenta Gold Khussa",
      "cat": "shoes",
      "price": 2799,
      "was": 3499,
      "stock": 13,
      "rating": 4.7,
      "reviews": 21,
      "badge": "New",
      "sizes": [
        "36",
        "37",
        "38",
        "39",
        "40"
      ],
      "desc": "Magenta silk khussa with dense gold threadwork, handmade by our partner artisans. Mehndi-ready.",
      "img": "assets/img-35514799db39.webp"
    },
    {
      "id": "p9",
      "name": "Ruby Royale Necklace Set",
      "cat": "jewellery",
      "price": 3999,
      "was": 5499,
      "stock": 10,
      "rating": 4.9,
      "reviews": 33,
      "badge": "Sale",
      "sizes": [
        "One Size"
      ],
      "desc": "Gold-plated necklace and earring set with ruby-red stones and crystal edging, presented on satin. Arrives in a gift-ready box.",
      "img": "assets/img-592562e31aa5.webp"
    },
    {
      "id": "p10",
      "name": "Golden Choker Set",
      "cat": "jewellery",
      "price": 4499,
      "was": 5999,
      "stock": 7,
      "rating": 5.0,
      "reviews": 19,
      "badge": "Bestseller",
      "sizes": [
        "One Size"
      ],
      "desc": "A sculpted gold collar choker with a crystal medallion pendant and matching studs — the set our walima brides ask for by name.",
      "img": "assets/img-c977465266be.webp"
    },
    {
      "id": "p11",
      "name": "Crystal CZ Necklace Set",
      "cat": "jewellery",
      "price": 3499,
      "was": 4499,
      "stock": 15,
      "rating": 4.6,
      "reviews": 14,
      "badge": "",
      "sizes": [
        "One Size"
      ],
      "desc": "Gold-plated cubic-zirconia necklace and drop earrings with a modern asymmetric floral design. Sparkle that photographs beautifully.",
      "img": "assets/img-b1ad6059da3c.webp"
    },
    {
      "id": "p12",
      "name": "Noir Gold Handbag",
      "cat": "more",
      "price": 5999,
      "was": 7999,
      "stock": 9,
      "rating": 4.8,
      "reviews": 26,
      "badge": "New",
      "sizes": [
        "One Size"
      ],
      "desc": "Structured black-and-gold shopper with twin handles, gold hardware and room for everything a long day demands.",
      "img": "assets/img-c1b02fea4501.webp"
    }
  ],
  "img_options": [
    {
      "path": "assets/img-9d320b1eb4c6.jpg",
      "label": "Bridal black & gold gown"
    },
    {
      "path": "assets/img-6f2d656cdab7.jpg",
      "label": "Mint embroidered suit"
    },
    {
      "path": "assets/img-de3094a9648a.jpg",
      "label": "Grey formal suit"
    },
    {
      "path": "assets/img-69359f21d2ad.jpg",
      "label": "Aqua festive suit"
    },
    {
      "path": "assets/img-2c755164dc00.jpg",
      "label": "Maroon party suit"
    },
    {
      "path": "assets/img-1e5a8a5bc384.webp",
      "label": "Gold heels"
    },
    {
      "path": "assets/img-597b4810da89.webp",
      "label": "Cream khussa"
    },
    {
      "path": "assets/img-35514799db39.webp",
      "label": "Magenta khussa"
    },
    {
      "path": "assets/img-592562e31aa5.webp",
      "label": "Ruby necklace set"
    },
    {
      "path": "assets/img-c977465266be.webp",
      "label": "Gold choker set"
    },
    {
      "path": "assets/img-b1ad6059da3c.webp",
      "label": "Crystal necklace set"
    },
    {
      "path": "assets/img-c1b02fea4501.webp",
      "label": "Gold handbag"
    },
    {
      "path": "assets/img-1879e780651d.webp",
      "label": "Black & gold bridal (hero)"
    }
  ],
  "promos": [
    {
      "code": "WELCOME10",
      "off": 10
    }
  ],
  "settings": {
    "announce": "Free delivery across Pakistan on orders over Rs 10,000 · Use code WELCOME10 for 10% off",
    "phone": "03706047273",
    "fee": 300,
    "freeOver": 10000,
    "jazzcash_number": "",
    "easypaisa_number": "",
    "bank_details": ""
  }
};

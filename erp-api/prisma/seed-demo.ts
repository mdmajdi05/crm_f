import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcrypt";
import { PrismaClient } from "../src/generated/prisma/client";
import type {
  ContactType,
  Department,
  EmailCategory,
  EmailLabel,
  EmailSource,
  LeadStatus,
  ModuleName,
  Priority,
  PublishState,
  Role,
  TaskStatus,
} from "../src/generated/prisma/enums";

const DEMO_PASSWORD = "Demo1234!";

const DAY_MS = 24 * 60 * 60 * 1000;

function placeholder(width: number, height: number, text: string, background = "0f172a") {
  return `https://placehold.co/${width}x${height}/${background}/ffffff?text=${encodeURIComponent(text)}`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bodyParts(fromName: string, message: string) {
  const textBody = `Hi NegBuy team,\n\n${message}\n\nKind regards,\n${fromName}`;
  const paragraphs = message
    .split("\n\n")
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br/>")}</p>`)
    .join("");
  const htmlBody = `<p>Hi NegBuy team,</p>${paragraphs}<p>Kind regards,<br/>${escapeHtml(fromName)}</p>`;
  return { textBody, htmlBody };
}

type UserKey =
  | "crmAdmin"
  | "cmsAdmin"
  | "omar"
  | "fatima"
  | "bilal"
  | "hamza"
  | "zainab"
  | "usman"
  | "hira"
  | "danish"
  | "nida";

type TeamKey = "salesEU" | "salesME" | "purchase";
type SiteKey = "global" | "uae";

const TEAM_NAMES: Record<TeamKey, string> = {
  salesEU: "Sales Europe",
  salesME: "Sales Middle East",
  purchase: "Purchase Global Sourcing",
};

const TEAM_DEPARTMENTS: Record<TeamKey, Department> = {
  salesEU: "SALES",
  salesME: "SALES",
  purchase: "PURCHASE",
};

const TEAM_LEADERS: Record<TeamKey, UserKey> = {
  salesEU: "omar",
  salesME: "fatima",
  purchase: "bilal",
};

const TEAM_MEMBERS: Record<TeamKey, UserKey[]> = {
  salesEU: ["hamza", "zainab"],
  salesME: ["usman"],
  purchase: ["hira", "danish"],
};

function mailboxFor(site: SiteKey, department: Department) {
  if (site === "uae") {
    return department === "SALES" ? "sales@negbuy.ae" : "purchase@negbuy.ae";
  }
  return department === "SALES" ? "sales@negbuy.com" : "purchase@negbuy.com";
}

interface DemoUser {
  key: UserKey;
  name: string;
  email: string;
  phone: string;
  memberships: Array<{ module: ModuleName; role: Role }>;
  pending?: boolean;
}

const USERS: DemoUser[] = [
  {
    key: "crmAdmin",
    name: "Ayesha Khan",
    email: "crm.admin@negbuy.example",
    phone: "+44 20 7946 0101",
    memberships: [
      { module: "CRM", role: "ADMIN" },
      { module: "HRMS", role: "ADMIN" },
    ],
  },
  {
    key: "cmsAdmin",
    name: "Sara Malik",
    email: "cms.admin@negbuy.example",
    phone: "+44 20 7946 0102",
    memberships: [
      { module: "CMS", role: "ADMIN" },
      { module: "HRMS", role: "MEMBER" },
    ],
  },
  {
    key: "omar",
    name: "Omar Farooq",
    email: "omar.farooq@negbuy.example",
    phone: "+44 20 7946 0111",
    memberships: [
      { module: "CRM", role: "TEAM_LEADER" },
      { module: "HRMS", role: "TEAM_LEADER" },
    ],
  },
  {
    key: "fatima",
    name: "Fatima Noor",
    email: "fatima.noor@negbuy.example",
    phone: "+971 4 555 0112",
    memberships: [
      { module: "CRM", role: "TEAM_LEADER" },
      { module: "HRMS", role: "TEAM_LEADER" },
    ],
  },
  {
    key: "bilal",
    name: "Bilal Ahmed",
    email: "bilal.ahmed@negbuy.example",
    phone: "+44 20 7946 0113",
    memberships: [
      { module: "CRM", role: "TEAM_LEADER" },
      { module: "HRMS", role: "TEAM_LEADER" },
    ],
  },
  {
    key: "hamza",
    name: "Hamza Tariq",
    email: "hamza.tariq@negbuy.example",
    phone: "+44 20 7946 0121",
    memberships: [
      { module: "CRM", role: "MEMBER" },
      { module: "HRMS", role: "MEMBER" },
    ],
  },
  {
    key: "zainab",
    name: "Zainab Ali",
    email: "zainab.ali@negbuy.example",
    phone: "+44 20 7946 0122",
    memberships: [
      { module: "CRM", role: "MEMBER" },
      { module: "HRMS", role: "MEMBER" },
    ],
  },
  {
    key: "usman",
    name: "Usman Sheikh",
    email: "usman.sheikh@negbuy.example",
    phone: "+971 4 555 0123",
    memberships: [
      { module: "CRM", role: "MEMBER" },
      { module: "HRMS", role: "MEMBER" },
    ],
  },
  {
    key: "hira",
    name: "Hira Siddiqui",
    email: "hira.siddiqui@negbuy.example",
    phone: "+44 20 7946 0124",
    memberships: [
      { module: "CRM", role: "MEMBER" },
      { module: "HRMS", role: "MEMBER" },
    ],
  },
  {
    key: "danish",
    name: "Danish Raza",
    email: "danish.raza@negbuy.example",
    phone: "+44 20 7946 0125",
    memberships: [
      { module: "CRM", role: "MEMBER" },
      { module: "HRMS", role: "MEMBER" },
    ],
  },
  {
    key: "nida",
    name: "Nida Hussain",
    email: "nida.hussain@negbuy.example",
    phone: "+44 20 7946 0131",
    memberships: [
      { module: "CRM", role: "MEMBER" },
      { module: "HRMS", role: "MEMBER" },
    ],
    pending: true,
  },
];

const DEMO_TEMPLATES: Array<{
  name: string;
  subject: string;
  body: string;
  department: Department | null;
}> = [
  {
    name: "Sales - stock and lead time check",
    subject: "Stock update for your requested parts",
    department: "SALES",
    body: [
      "Hello,",
      "",
      "Good news - we have checked stock for the parts you requested.",
      "",
      "Please confirm the final quantities and delivery address and we will issue the formal quotation, including lead time and shipping costs.",
      "",
      "Kind regards,",
      "NegBuy Sales",
    ].join("\n"),
  },
  {
    name: "Sales - quotation follow-up",
    subject: "Following up on your NegBuy quotation",
    department: "SALES",
    body: [
      "Hello,",
      "",
      "We wanted to follow up on the quotation we sent earlier. If the pricing or lead times need review, let us know the target date and we will check alternatives.",
      "",
      "Kind regards,",
      "NegBuy Sales",
    ].join("\n"),
  },
  {
    name: "Purchase - supplier availability request",
    subject: "Availability and price request",
    department: "PURCHASE",
    body: [
      "Hello,",
      "",
      "Please confirm availability, condition, warranty and your best price for the parts listed below. Let us know the quantity available and the earliest dispatch date.",
      "",
      "Kind regards,",
      "NegBuy Purchasing",
    ].join("\n"),
  },
  {
    name: "Sales - manual lead first response",
    subject: "Thanks for speaking with NegBuy",
    department: "SALES",
    body: [
      "Hello,",
      "",
      "Thank you for your call today. We have noted your requirements and will come back shortly with pricing and availability.",
      "",
      "Kind regards,",
      "NegBuy Sales",
    ].join("\n"),
  },
];

interface EmailSeed {
  id: string;
  site: SiteKey;
  fromName: string;
  fromEmail: string;
  subject: string;
  category: EmailCategory;
  department: Department;
  label: EmailLabel;
  leadStatus?: LeadStatus;
  team?: TeamKey | null;
  assignee?: UserKey | null;
  source?: EmailSource;
  daysAgo: number;
  message: string;
  reply?: { by: UserKey; body: string };
}

const EMAILS: EmailSeed[] = [
  {
    id: "demo_email_01",
    site: "global",
    fromName: "James Whitfield",
    fromEmail: "j.whitfield@northbridge-marine.example",
    subject: "RFQ: SKF 6205-2RS bearings - 240 units",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "QUOTED",
    team: "salesEU",
    assignee: "hamza",
    source: "INBOUND",
    daysAgo: 0,
    message:
      "We need a quotation for 240 pcs of SKF 6205-2RS deep groove ball bearings, C3 clearance, delivered to our Southampton yard by the end of the month. Please confirm stock and lead time.\n\nPart: SKF 6205-2RS\nQuantity: 240\nRequired delivery: end of month",
    reply: {
      by: "omar",
      body: "Thanks James - we have 1,240 pcs in stock and can ship within 48 hours. The formal quotation for GBP pricing is on its way.",
    },
  },
  {
    id: "demo_email_02",
    site: "global",
    fromName: "Priya Raman",
    fromEmail: "p.raman@vertex-automation.example",
    subject: "Urgent quote - Siemens 6ES7 PLC modules",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "NEW",
    team: "salesEU",
    assignee: "zainab",
    source: "INBOUND",
    daysAgo: 0,
    message:
      "Our production line is down and we need 4 x Siemens S7-1200 CPU 1214C modules (6ES7214-1AG40-0XB0) and 2 x SM 1234 analog input modules. Can you quote today with next-day dispatch?",
  },
  {
    id: "demo_email_03",
    site: "global",
    fromName: "Lars Vandenberg",
    fromEmail: "lars.v@port-equip.example",
    subject: "Delivery lead time to Rotterdam",
    category: "ENQUIRY",
    department: "SALES",
    label: "VALID",
    team: "salesEU",
    assignee: "hamza",
    source: "INBOUND",
    daysAgo: 1,
    message:
      "We are considering a framework order for contactors and circuit breakers. How long does delivery to Rotterdam usually take, and do you handle customs paperwork?",
  },
  {
    id: "demo_email_04",
    site: "global",
    fromName: "Megan Osei",
    fromEmail: "megan.osei@harbour-fabrication.example",
    subject: "Bulk order of ABB contactors",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "CONTACTED",
    team: "salesEU",
    assignee: "hamza",
    source: "INBOUND",
    daysAgo: 1,
    message:
      "Please quote 120 x ABB AF09-30-10-13 contactors and 40 x Eaton XTCE032C10 contactors. We can confirm the order this week if the pricing is competitive.",
  },
  {
    id: "demo_email_05",
    site: "global",
    fromName: "Tobias Klein",
    fromEmail: "t.klein@rhein-werke.example",
    subject: "Datasheet request: Fluke 87V",
    category: "ENQUIRY",
    department: "SALES",
    label: "VALID",
    team: "salesEU",
    assignee: "zainab",
    source: "INBOUND",
    daysAgo: 2,
    message:
      "Could you send the full datasheet and calibration certificate details for the Fluke 87V industrial multimeter? We need it for an internal approval.",
  },
  {
    id: "demo_email_06",
    site: "global",
    fromName: "Amelia Shaw",
    fromEmail: "a.shaw@coastal-power.example",
    subject: "PO confirmation - Eaton circuit breakers",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "WON",
    team: "salesEU",
    assignee: "hamza",
    source: "INBOUND",
    daysAgo: 3,
    message:
      "Confirmed - please proceed with the purchase order for the Eaton circuit breakers discussed. Our procurement team will send the official PO reference this afternoon.",
  },
  {
    id: "demo_email_07",
    site: "global",
    fromName: "Diego Marquez",
    fromEmail: "d.marquez@iberia-hydraulics.example",
    subject: "Pricing for Parker hydraulic pumps",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "LOST",
    team: "salesEU",
    assignee: "zainab",
    source: "INBOUND",
    daysAgo: 4,
    message:
      "Thank you for the quote. We have decided to go with a local distributor this time because the lead time was too long for our project. We will keep your details for future requirements.",
  },
  {
    id: "demo_email_08",
    site: "global",
    fromName: "Marketing Growth Team",
    fromEmail: "growth@seo-boost.example",
    subject: "Exclusive SEO offer - rank #1 on Google",
    category: "UNCLASSIFIED",
    department: "SALES",
    label: "SPAM",
    daysAgo: 2,
    message:
      "Hello, we can put your website on the first page of Google within 30 days. Reply now for a special discount.",
  },
  {
    id: "demo_email_09",
    site: "global",
    fromName: "Robert Hayes",
    fromEmail: "r.hayes@oldmill-engineering.example",
    subject: "Part number cross-reference needed",
    category: "UNCLASSIFIED",
    department: "SALES",
    label: "UNREVIEWED",
    daysAgo: 0,
    message:
      "We have an old stock list with legacy part numbers and need help cross-referencing them to current equivalents. Is this something your team can review?",
  },
  {
    id: "demo_email_10",
    site: "global",
    fromName: "Sofia Almeida",
    fromEmail: "s.almeida@atlantic-foods.example",
    subject: "Question about your returns policy",
    category: "UNCLASSIFIED",
    department: "SALES",
    label: "UNREVIEWED",
    team: "salesEU",
    assignee: null,
    daysAgo: 0,
    message:
      "Before we place our first order, can you confirm your returns policy for unused components and whether there is a restocking fee?",
  },
  {
    id: "demo_email_11",
    site: "uae",
    fromName: "Khalid Al Mansoori",
    fromEmail: "k.mansoori@jebelindustrial.example",
    subject: "RFQ: Honeywell gas detectors for Jebel Ali plant",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "NEW",
    team: "salesME",
    assignee: "usman",
    daysAgo: 0,
    message:
      "We require 12 x Honeywell Sensepoint XCD gas detectors for our Jebel Ali plant. Please quote with calibration certificates and delivery to Dubai.",
    reply: {
      by: "fatima",
      body: "Hello Khalid - thank you for the enquiry. We can supply 12 units from stock and will send the formal quote with calibration certificates within the hour.",
    },
  },
  {
    id: "demo_email_12",
    site: "uae",
    fromName: "Reem Haddad",
    fromEmail: "r.haddad@gulfswitchgear.example",
    subject: "Quote request - Schneider MCCB 250A",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "CONTACTED",
    team: "salesME",
    assignee: "usman",
    daysAgo: 1,
    message:
      "Please provide your best price for 6 x Schneider Compact NSX250 MCCB 250A units, 4-pole if available. Delivery is to our Sharjah warehouse.",
  },
  {
    id: "demo_email_13",
    site: "uae",
    fromName: "Ahmed Al Nuaimi",
    fromEmail: "ahmed.n@emirates-contracting.example",
    subject: "Tender: PPE for 120 technicians",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "QUOTED",
    team: "salesME",
    assignee: "usman",
    daysAgo: 2,
    message:
      "We are preparing a tender for 120 technicians and need pricing for safety helmets, high-visibility vests, gloves and 3M fall arrest harnesses. Can you support a bulk quotation?",
  },
  {
    id: "demo_email_14",
    site: "uae",
    fromName: "Noura Al Hashimi",
    fromEmail: "noura@dammam-logistics.example",
    subject: "Do you ship to Dammam?",
    category: "ENQUIRY",
    department: "SALES",
    label: "VALID",
    team: "salesME",
    assignee: "usman",
    daysAgo: 3,
    message:
      "Do you deliver to Dammam in Saudi Arabia? We need a small order of isolator switches and would like to know the shipping cost and timeline.",
  },
  {
    id: "demo_email_15",
    site: "uae",
    fromName: "Sanjay Menon",
    fromEmail: "sanjay.menon@alnoorsafety.example",
    subject: "Order: 3M safety harnesses",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "WON",
    team: "salesME",
    assignee: "usman",
    daysAgo: 5,
    message:
      "We confirm the order for 40 x 3M DBI-SALA fall arrest harnesses. Please raise the invoice against our Dubai trading account.",
  },
  {
    id: "demo_email_16",
    site: "uae",
    fromName: "Yousef Karim",
    fromEmail: "y.karim@redsea-marine.example",
    subject: "Price too high - bearings",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "LOST",
    team: "salesME",
    assignee: "usman",
    daysAgo: 6,
    message:
      "Your price for the SKF spherical roller bearings is higher than another supplier. We have placed the order elsewhere, but may review again next quarter.",
  },
  {
    id: "demo_email_17",
    site: "uae",
    fromName: "Layla Saleh",
    fromEmail: "layla.saleh@desert-tech.example",
    subject: "Arabic product catalogue request",
    category: "UNCLASSIFIED",
    department: "SALES",
    label: "UNREVIEWED",
    daysAgo: 1,
    message: "Please send an Arabic version of your product catalogue for our procurement team.",
  },
  {
    id: "demo_email_18",
    site: "uae",
    fromName: "Prize Department",
    fromEmail: "winner@lucky-draw.example",
    subject: "You have won a prize",
    category: "UNCLASSIFIED",
    department: "SALES",
    label: "SPAM",
    daysAgo: 4,
    message:
      "Congratulations! Your company has been selected to receive a free prize. Click the link to claim.",
  },
  {
    id: "demo_email_19",
    site: "uae",
    fromName: "Mariam Al Suwaidi",
    fromEmail: "mariam@zenith-facilities.example",
    subject: "Invoice copy request",
    category: "UNCLASSIFIED",
    department: "SALES",
    label: "UNREVIEWED",
    team: "salesME",
    assignee: null,
    daysAgo: 0,
    message:
      "Could you resend the invoice for our last order of safety gloves? We cannot locate the original email.",
  },
  {
    id: "demo_email_20",
    site: "global",
    fromName: "Erik Lindqvist",
    fromEmail: "erik.l@nordic-surplus.example",
    subject: "Supplier availability: SKF bearings - surplus stock",
    category: "ENQUIRY",
    department: "PURCHASE",
    label: "VALID",
    team: "purchase",
    assignee: "hira",
    daysAgo: 0,
    message:
      "We have 600 pcs of genuine SKF 6205-2RS bearings in surplus stock, sealed boxes, dated 2025. Please let us know if you are buying.",
    reply: {
      by: "bilal",
      body: "Hello Erik - please share your price per lot and a photo of the packaging. We are reviewing surplus bearing stock this week.",
    },
  },
  {
    id: "demo_email_21",
    site: "global",
    fromName: "Grace Miller",
    fromEmail: "g.miller@circuit-reclaim.example",
    subject: "Need source for obsolete ABB drive boards",
    category: "ENQUIRY",
    department: "PURCHASE",
    label: "VALID",
    team: "purchase",
    assignee: "danish",
    daysAgo: 1,
    message:
      "We are looking for 10 x obsolete ABB drive control boards for ACS800 units. If you can source them, please share price and warranty terms.",
  },
  {
    id: "demo_email_22",
    site: "global",
    fromName: "Thomas Becker",
    fromEmail: "t.becker@industrialsurplus.example",
    subject: "Offer: 500 pcs Siemens contactors, new surplus",
    category: "ENQUIRY",
    department: "PURCHASE",
    label: "VALID",
    team: "purchase",
    assignee: "hira",
    daysAgo: 2,
    message:
      "We have an opportunity to buy 500 new surplus Siemens contactors from a plant closure. Would NegBuy be interested in taking the lot? Price is negotiable for a quick decision.",
  },
  {
    id: "demo_email_23",
    site: "global",
    fromName: "Kevin Zhang",
    fromEmail: "kevin@netclearance-parts.example",
    subject: "Sell us your excess Cisco switches",
    category: "UNCLASSIFIED",
    department: "PURCHASE",
    label: "UNREVIEWED",
    daysAgo: 0,
    message:
      "We buy excess networking hardware and can offer competitive prices for your surplus inventory. Please get in touch if you have stock to clear.",
  },
  {
    id: "demo_email_24",
    site: "global",
    fromName: "Paula Santos",
    fromEmail: "p.santos@mendes-industrial.example",
    subject: "Quotation needed: Parker seals",
    category: "ENQUIRY",
    department: "PURCHASE",
    label: "VALID",
    team: "purchase",
    assignee: "hira",
    daysAgo: 3,
    message:
      "Can you quote for 200 x Parker hydraulic seal kits suitable for PGP511 pumps? We need delivery to Lisbon.",
  },
  {
    id: "demo_email_25",
    site: "uae",
    fromName: "Luxury Deals",
    fromEmail: "offers@wholesale-watches.example",
    subject: "Wholesale watches - bulk deal",
    category: "UNCLASSIFIED",
    department: "PURCHASE",
    label: "SPAM",
    daysAgo: 5,
    message:
      "Huge discounts on branded watches for your team. Limited stock available, reply today.",
  },
  {
    id: "demo_email_26",
    site: "uae",
    fromName: "Rashid Al Falasi",
    fromEmail: "rashid@emirates-electrical.example",
    subject: "Looking for Eaton breaker surplus",
    category: "ENQUIRY",
    department: "PURCHASE",
    label: "VALID",
    team: "purchase",
    assignee: "danish",
    daysAgo: 1,
    message:
      "We are short of Eaton MCCBs for a retrofit project. If you have surplus stock or can source 25 units quickly, please let us know.",
  },
  {
    id: "demo_email_27",
    site: "uae",
    fromName: "Hassan Mahmoud",
    fromEmail: "hassan@shipping-lines.example",
    subject: "Shipping documents query",
    category: "UNCLASSIFIED",
    department: "PURCHASE",
    label: "UNREVIEWED",
    team: "purchase",
    assignee: null,
    daysAgo: 0,
    message:
      "Please send the commercial invoice and packing list for the shipment that left last week. Our customs broker needs the documents today.",
  },
  {
    id: "demo_email_28",
    site: "global",
    fromName: "Daniel Okafor",
    fromEmail: "daniel.okafor@meridian-energy.example",
    subject: "Sourcing request: discontinued Honeywell sensors",
    category: "LEAD",
    department: "PURCHASE",
    label: "VALID",
    leadStatus: "NEW",
    team: "purchase",
    assignee: "hira",
    source: "FORM",
    daysAgo: 0,
    message:
      "We need help sourcing 30 discontinued Honeywell pressure sensors for an offshore platform upgrade. If you have a sourcing desk, please advise on feasibility and lead time.",
  },
  {
    id: "demo_email_29",
    site: "global",
    fromName: "Elena Petrova",
    fromEmail: "elena@baltic-marine.example",
    subject: "Can you source 40 pcs Fluke multimeter?",
    category: "LEAD",
    department: "PURCHASE",
    label: "VALID",
    leadStatus: "CONTACTED",
    team: "purchase",
    assignee: "danish",
    daysAgo: 2,
    message:
      "We are looking for 40 pcs of the Fluke 87V multimeter for our fleet engineers. Could you confirm if you can source this quantity and at what price?",
  },
  {
    id: "demo_email_30",
    site: "global",
    fromName: "Oliver Grant",
    fromEmail: "oliver@freight-partners.example",
    subject: "Partnership proposal - logistics",
    category: "UNCLASSIFIED",
    department: "PURCHASE",
    label: "UNREVIEWED",
    daysAgo: 1,
    message:
      "We are a freight forwarding company interested in partnering with NegBuy for international shipments. Who is the right person to discuss rates?",
  },
  {
    id: "demo_email_31",
    site: "global",
    fromName: "James Whitfield",
    fromEmail: "j.whitfield@northbridge-marine.example",
    subject: "Follow-up: quote for 80 proximity sensors",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "QUOTED",
    team: "salesEU",
    assignee: "zainab",
    daysAgo: 5,
    message:
      "Following up on our request for 80 inductive proximity sensors. Could you confirm whether the quoted lead time includes shipping to Southampton?",
  },
  {
    id: "demo_email_32",
    site: "global",
    fromName: "Hannah Brooks",
    fromEmail: "h.brooks@facility-care.example",
    subject: "Manual lead - call from facilities manager",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "NEW",
    team: "salesEU",
    assignee: "hamza",
    source: "MANUAL",
    daysAgo: 0,
    message:
      "Lead captured from a phone call: facilities manager at a regional hospital group asked for pricing on 200 x LED high-bay fixtures and 50 x Eaton breakers. Follow up on Monday morning.",
  },
  {
    id: "demo_email_33",
    site: "global",
    fromName: "Amelia Shaw",
    fromEmail: "a.shaw@coastal-power.example",
    subject: "Repeat order: shaft seals",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "WON",
    team: "salesEU",
    assignee: "hamza",
    daysAgo: 8,
    message:
      "Please repeat the same order of shaft seals from last quarter - 150 pieces. Our PO will follow once you confirm the price is unchanged.",
  },
  {
    id: "demo_email_34",
    site: "uae",
    fromName: "Yousef Karim",
    fromEmail: "y.karim@redsea-marine.example",
    subject: "Annual framework - pumps",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "LOST",
    team: "salesME",
    assignee: "usman",
    daysAgo: 10,
    message:
      "After reviewing the framework pricing we have decided to split the award between two suppliers. Thank you for the detailed proposal.",
  },
  {
    id: "demo_email_35",
    site: "global",
    fromName: "Erik Lindqvist",
    fromEmail: "erik.l@nordic-surplus.example",
    subject: "Supplier: surplus SKF bearings available",
    category: "ENQUIRY",
    department: "PURCHASE",
    label: "VALID",
    team: "purchase",
    assignee: "hira",
    daysAgo: 12,
    message:
      "Following up on our earlier note - we still have 400 pcs of surplus SKF bearings available. Let us know if you would like to make an offer.",
  },
  {
    id: "demo_email_36",
    site: "global",
    fromName: "Megan Osei",
    fromEmail: "megan.osei@harbour-fabrication.example",
    subject: "Quote revision: ABB contactors",
    category: "LEAD",
    department: "SALES",
    label: "VALID",
    leadStatus: "QUOTED",
    team: "salesEU",
    assignee: "zainab",
    daysAgo: 12,
    message:
      "Could you revise the quote for 60 x ABB AF09 contactors with delivery to our Glasgow site instead of Manchester?",
  },
];

interface TaskSeed {
  id: string;
  team: TeamKey;
  assignee: UserKey;
  createdBy: UserKey;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  dueInDays: number;
  emailId?: string;
  createdDaysAgo: number;
}

const TASKS: TaskSeed[] = [
  {
    id: "demo_task_01",
    team: "salesEU",
    assignee: "hamza",
    createdBy: "omar",
    title: "Send formal quote for SKF bearing RFQ",
    description:
      "Prepare GBP quotation for 240 pcs SKF 6205-2RS including delivery to Southampton and confirm 48-hour dispatch.",
    status: "TODO",
    priority: "HIGH",
    dueInDays: 2,
    emailId: "demo_email_01",
    createdDaysAgo: 0,
  },
  {
    id: "demo_task_02",
    team: "salesEU",
    assignee: "zainab",
    createdBy: "omar",
    title: "Confirm PLC module lead times with supplier",
    description:
      "Check stock and next-day dispatch options for S7-1200 CPU and SM 1234 modules for Vertex Automation.",
    status: "IN_PROGRESS",
    priority: "HIGH",
    dueInDays: 1,
    emailId: "demo_email_02",
    createdDaysAgo: 0,
  },
  {
    id: "demo_task_03",
    team: "salesEU",
    assignee: "hamza",
    createdBy: "omar",
    title: "Update notes for Northbridge Marine",
    description:
      "Record agreed pricing and delivery terms on the customer record after the first quotation reply.",
    status: "DONE",
    priority: "LOW",
    dueInDays: -3,
    emailId: "demo_email_01",
    createdDaysAgo: 4,
  },
  {
    id: "demo_task_04",
    team: "salesEU",
    assignee: "zainab",
    createdBy: "omar",
    title: "Follow up on open quote for proximity sensors",
    description:
      "Call James Whitfield to confirm the revised delivery schedule and close the outstanding question.",
    status: "TODO",
    priority: "MEDIUM",
    dueInDays: -1,
    emailId: "demo_email_31",
    createdDaysAgo: 4,
  },
  {
    id: "demo_task_05",
    team: "salesME",
    assignee: "usman",
    createdBy: "fatima",
    title: "Prepare Honeywell gas detector compliance pack",
    description:
      "Collect calibration certificates and UAE conformity documents for the 12-unit Jebel Ali quotation.",
    status: "IN_PROGRESS",
    priority: "HIGH",
    dueInDays: 1,
    emailId: "demo_email_11",
    createdDaysAgo: 0,
  },
  {
    id: "demo_task_06",
    team: "salesME",
    assignee: "usman",
    createdBy: "fatima",
    title: "Check stock for Schneider MCCB 250A",
    description:
      "Confirm availability of 6 units and whether the 4-pole variant can be offered within the requested lead time.",
    status: "TODO",
    priority: "MEDIUM",
    dueInDays: 4,
    emailId: "demo_email_12",
    createdDaysAgo: 1,
  },
  {
    id: "demo_task_07",
    team: "salesME",
    assignee: "usman",
    createdBy: "fatima",
    title: "Share Arabic catalogue with Gulf Trading",
    description: "Send the translated catalogue and confirm the contact details for follow-up.",
    status: "DONE",
    priority: "MEDIUM",
    dueInDays: -2,
    createdDaysAgo: 5,
  },
  {
    id: "demo_task_08",
    team: "salesME",
    assignee: "usman",
    createdBy: "fatima",
    title: "Update UAE price list for PPE range",
    description:
      "Refresh pricing for helmets, harnesses and high-visibility clothing ahead of the next tender cycle.",
    status: "TODO",
    priority: "LOW",
    dueInDays: 7,
    createdDaysAgo: 2,
  },
  {
    id: "demo_task_09",
    team: "purchase",
    assignee: "hira",
    createdBy: "bilal",
    title: "Verify surplus SKF bearing stock with supplier",
    description:
      "Request photos, packaging details and price per lot for 600 pcs of surplus SKF 6205-2RS bearings.",
    status: "TODO",
    priority: "HIGH",
    dueInDays: 1,
    emailId: "demo_email_20",
    createdDaysAgo: 0,
  },
  {
    id: "demo_task_10",
    team: "purchase",
    assignee: "danish",
    createdBy: "bilal",
    title: "Find source for obsolete ABB drive boards",
    description:
      "Contact specialist repair and surplus suppliers for 10 x ACS800 control boards with warranty.",
    status: "IN_PROGRESS",
    priority: "MEDIUM",
    dueInDays: -1,
    emailId: "demo_email_21",
    createdDaysAgo: 2,
  },
  {
    id: "demo_task_11",
    team: "purchase",
    assignee: "hira",
    createdBy: "bilal",
    title: "Negotiate price on 500 Siemens contactors",
    description:
      "Review the plant closure lot, agree a target price and confirm the condition of the packaging.",
    status: "DONE",
    priority: "HIGH",
    dueInDays: -4,
    emailId: "demo_email_22",
    createdDaysAgo: 6,
  },
  {
    id: "demo_task_12",
    team: "purchase",
    assignee: "danish",
    createdBy: "bilal",
    title: "Request Eaton breaker surplus list",
    description:
      "Ask Emirates Electrical for a model list of the 25 Eaton MCCBs and confirm required trip ratings.",
    status: "TODO",
    priority: "MEDIUM",
    dueInDays: 5,
    emailId: "demo_email_26",
    createdDaysAgo: 1,
  },
  {
    id: "demo_task_13",
    team: "purchase",
    assignee: "hira",
    createdBy: "bilal",
    title: "Refresh supplier contacts for Q1",
    description:
      "Update phone numbers and primary contacts for the top ten surplus and OEM suppliers.",
    status: "TODO",
    priority: "LOW",
    dueInDays: 10,
    createdDaysAgo: 3,
  },
];

interface CategorySeed {
  key: string;
  site: SiteKey;
  name: string;
  slug: string;
  group: string;
  description: string;
  icon: string;
  features: string[];
}

const CATEGORIES: CategorySeed[] = [
  {
    key: "com-bearings",
    site: "global",
    name: "Bearings & Power Transmission",
    slug: "bearings-power-transmission",
    group: "Mechanical",
    description:
      "Ball and roller bearings, seals, belts and power transmission components for rotating equipment.",
    icon: "cog",
    features: ["Deep groove ball bearings", "Seals and O-rings", "Linear motion"],
  },
  {
    key: "com-automation",
    site: "global",
    name: "Automation & Control",
    slug: "automation-control",
    group: "Automation",
    description:
      "PLC modules, industrial drives, HMIs and sensors for factory and process automation.",
    icon: "cpu",
    features: ["PLC modules", "Sensors", "Drives and HMIs"],
  },
  {
    key: "com-electrical",
    site: "global",
    name: "Electrical & Electronics",
    slug: "electrical-electronics",
    group: "Electrical",
    description:
      "Circuit protection, contactors, switchgear and industrial test instruments from leading brands.",
    icon: "zap",
    features: ["Circuit breakers", "Contactors", "Test instruments"],
  },
  {
    key: "com-hydraulics",
    site: "global",
    name: "Hydraulics & Pneumatics",
    slug: "hydraulics-pneumatics",
    group: "Fluid Power",
    description:
      "Hydraulic pumps, valves, seal kits and pneumatic fittings for mobile and plant machinery.",
    icon: "droplet",
    features: ["Hydraulic pumps", "Valves", "Pneumatic fittings"],
  },
  {
    key: "com-safety",
    site: "global",
    name: "Safety & PPE",
    slug: "safety-ppe",
    group: "Safety",
    description:
      "Gas detection, fall protection and personal protective equipment for industrial sites.",
    icon: "shield-check",
    features: ["Gas detection", "Fall protection", "Hand protection"],
  },
  {
    key: "com-fasteners",
    site: "global",
    name: "Fasteners & Hardware",
    slug: "fasteners-hardware",
    group: "Mechanical",
    description:
      "Standard and specialist fasteners, washers and threaded hardware for maintenance teams.",
    icon: "wrench",
    features: ["Bolts and nuts", "Washers", "Threaded rod"],
  },
  {
    key: "ae-electrical",
    site: "uae",
    name: "Electrical Supplies",
    slug: "electrical-supplies",
    group: "Electrical",
    description:
      "Switchgear, breakers, isolators and cabling accessories for commercial and industrial projects.",
    icon: "zap",
    features: ["Switchgear", "Cabling", "Lighting"],
  },
  {
    key: "ae-safety",
    site: "uae",
    name: "Safety & PPE",
    slug: "safety-ppe",
    group: "Safety",
    description: "Head, hand and fall protection plus portable gas detection for Gulf worksites.",
    icon: "shield-check",
    features: ["Head protection", "Gas detection", "High-visibility"],
  },
  {
    key: "ae-tools",
    site: "uae",
    name: "Industrial Tools",
    slug: "industrial-tools",
    group: "Tools",
    description:
      "Hand tools, power tools and test equipment for installation and maintenance crews.",
    icon: "wrench",
    features: ["Power tools", "Hand tools", "Measuring"],
  },
  {
    key: "ae-spares",
    site: "uae",
    name: "Spare Parts",
    slug: "spare-parts",
    group: "Maintenance",
    description: "Motors, pumps, bearings and replacement components for plant shutdowns.",
    icon: "settings",
    features: ["Motors", "Pumps", "Bearings"],
  },
];

interface BrandSeed {
  key: string;
  name: string;
  slug: string;
  group: string;
  description: string;
  aliases: string[];
  categoryKeys: string[];
}

const BRANDS: BrandSeed[] = [
  {
    key: "skf",
    name: "SKF",
    slug: "skf",
    group: "Mechanical",
    description: "Bearings, seals and power transmission products.",
    aliases: ["Svenska Kullagerfabriken"],
    categoryKeys: ["com-bearings", "ae-spares"],
  },
  {
    key: "siemens",
    name: "Siemens",
    slug: "siemens",
    group: "Automation",
    description: "Industrial automation, PLCs, drives and switchgear.",
    aliases: ["Siemens AG", "SIMATIC"],
    categoryKeys: ["com-automation", "com-electrical", "ae-electrical", "ae-spares"],
  },
  {
    key: "abb",
    name: "ABB",
    slug: "abb",
    group: "Automation",
    description: "Electrification, drives, contactors and isolators.",
    aliases: ["ASEA Brown Boveri"],
    categoryKeys: ["com-automation", "com-electrical", "ae-electrical", "ae-spares"],
  },
  {
    key: "schneider",
    name: "Schneider Electric",
    slug: "schneider-electric",
    group: "Electrical",
    description: "Circuit protection, switchgear and energy management.",
    aliases: ["Schneider", "Acti9", "Compact NSX"],
    categoryKeys: ["com-electrical", "ae-electrical"],
  },
  {
    key: "eaton",
    name: "Eaton",
    slug: "eaton",
    group: "Electrical",
    description: "Power distribution, circuit breakers and contactors.",
    aliases: ["Eaton Corporation"],
    categoryKeys: ["com-electrical", "ae-electrical"],
  },
  {
    key: "parker",
    name: "Parker Hannifin",
    slug: "parker-hannifin",
    group: "Fluid Power",
    description: "Hydraulic pumps, seals and motion technologies.",
    aliases: ["Parker"],
    categoryKeys: ["com-hydraulics", "com-bearings", "ae-spares"],
  },
  {
    key: "honeywell",
    name: "Honeywell",
    slug: "honeywell",
    group: "Safety",
    description: "Gas detection, sensing and industrial safety systems.",
    aliases: ["BW Technologies"],
    categoryKeys: ["com-safety", "com-automation", "ae-safety"],
  },
  {
    key: "fluke",
    name: "Fluke",
    slug: "fluke",
    group: "Test & Measurement",
    description: "Industrial test instruments and thermal imaging.",
    aliases: ["Fluke Corporation"],
    categoryKeys: ["com-electrical", "ae-tools"],
  },
  {
    key: "3m",
    name: "3M",
    slug: "3m",
    group: "Safety",
    description: "Personal protective equipment and fall protection.",
    aliases: ["DBI-SALA", "Peltor"],
    categoryKeys: ["com-safety", "ae-safety"],
  },
];

interface ProductSeed {
  key: string;
  site: SiteKey;
  slug: string;
  partNumber: string;
  nsn?: string;
  cage?: string;
  name: string;
  categoryKey: string;
  brandKey: string;
  price: number;
  stock: number;
  type: string;
  condition: string;
  stockStatus: string;
  tags: string[];
  description: string;
  shortDescription: string;
  specifications: Record<string, string>;
  datasheet?: boolean;
  crossReferences?: string[];
}

const PRODUCTS: ProductSeed[] = [
  {
    key: "skf-6205",
    site: "global",
    slug: "skf-6205-2rs-deep-groove-ball-bearing",
    partNumber: "SKF-6205-2RS",
    nsn: "3110-01-234-5678",
    cage: "1Z5N4",
    name: "SKF 6205-2RS Deep Groove Ball Bearing",
    categoryKey: "com-bearings",
    brandKey: "skf",
    price: 18.5,
    stock: 1240,
    type: "Ball Bearings",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["Double sealed", "25 mm bore", "C3 clearance"],
    description:
      "Single row deep groove ball bearing with contact seals on both sides. Pre-lubricated for low-maintenance operation in pumps, motors and conveyors.",
    shortDescription: "25 x 52 x 15 mm sealed deep groove ball bearing.",
    specifications: {
      Bore: "25 mm",
      "Outside Diameter": "52 mm",
      Width: "15 mm",
      Seal: "2RS",
      Clearance: "C3",
    },
    datasheet: true,
    crossReferences: ["6205DDU", "6205-2RS1"],
  },
  {
    key: "skf-6308",
    site: "global",
    slug: "skf-6308-2z-deep-groove-ball-bearing",
    partNumber: "SKF-6308-2Z",
    nsn: "3110-01-456-1029",
    cage: "1Z5N4",
    name: "SKF 6308-2Z Deep Groove Ball Bearing",
    categoryKey: "com-bearings",
    brandKey: "skf",
    price: 42,
    stock: 380,
    type: "Ball Bearings",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["Metal shielded", "40 mm bore", "High load"],
    description:
      "Robust deep groove ball bearing with metal shields for medium to high-speed applications in electric motors and gearboxes.",
    shortDescription: "40 x 90 x 23 mm shielded deep groove ball bearing.",
    specifications: {
      Bore: "40 mm",
      "Outside Diameter": "90 mm",
      Width: "23 mm",
      Seal: "2Z",
      Clearance: "CN",
    },
    crossReferences: ["6308ZZ"],
  },
  {
    key: "siemens-cpu",
    site: "global",
    slug: "siemens-s7-1200-cpu-1214c",
    partNumber: "6ES7214-1AG40-0XB0",
    nsn: "7025-01-681-4420",
    name: "Siemens SIMATIC S7-1200 CPU 1214C",
    categoryKey: "com-automation",
    brandKey: "siemens",
    price: 685,
    stock: 42,
    type: "PLC Modules",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["24 V DC", "Profinet", "14 DI / 10 DO"],
    description:
      "Compact SIMATIC S7-1200 central processing unit with integrated 14 digital inputs, 10 relay outputs and 2 analog inputs. Dual Ethernet Profinet ports for plant networking.",
    shortDescription: "Compact PLC CPU with integrated I/O and Profinet.",
    specifications: {
      Supply: "24 V DC",
      "Digital I/O": "14 DI / 10 DO",
      Interface: "Profinet",
      Memory: "100 kB work memory",
    },
    datasheet: true,
  },
  {
    key: "siemens-sm1234",
    site: "global",
    slug: "siemens-simatic-sm-1234-analog-module",
    partNumber: "6ES7234-4HE32-0XB0",
    name: "Siemens SIMATIC SM 1234 Analog I/O Module",
    categoryKey: "com-automation",
    brandKey: "siemens",
    price: 412,
    stock: 27,
    type: "PLC Modules",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["4 analog inputs", "2 analog outputs", "13-bit resolution"],
    description:
      "Analog input/output expansion module for the S7-1200 family with four voltage/current inputs and two analog outputs.",
    shortDescription: "4AI / 2AQ analog expansion module for S7-1200.",
    specifications: {
      Inputs: "4 analog",
      Outputs: "2 analog",
      Resolution: "13 bit",
      Mounting: "DIN rail",
    },
  },
  {
    key: "abb-af09",
    site: "global",
    slug: "abb-af09-contactor-9a",
    partNumber: "AF09-30-10-13",
    nsn: "5945-01-512-7743",
    name: "ABB AF09 3-Pole Contactor 9A",
    categoryKey: "com-electrical",
    brandKey: "abb",
    price: 24.75,
    stock: 860,
    type: "Contactors",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["9 A AC-3", "24 V DC coil", "1 NO auxiliary"],
    description:
      "AF09 universal contactor for motor control and power switching. Wide control voltage range with built-in surge suppression.",
    shortDescription: "9 A three-pole contactor with 24 V DC coil.",
    specifications: { "Rated current": "9 A AC-3", Coil: "24 V DC", Poles: "3", Auxiliary: "1 NO" },
    crossReferences: ["AF09-30-10-13K"],
  },
  {
    key: "abb-acs580",
    site: "global",
    slug: "abb-acs580-variable-frequency-drive-7-5kw",
    partNumber: "ACS580-01-018A-4",
    name: "ABB ACS580 Variable Frequency Drive 7.5 kW",
    categoryKey: "com-automation",
    brandKey: "abb",
    price: 1285,
    stock: 9,
    type: "Drives",
    condition: "New",
    stockStatus: "Low Stock",
    tags: ["7.5 kW", "400 V", "Wall mounted"],
    description:
      "General purpose wall-mounted drive for pumps, fans and conveyors. Simple setup with intuitive control panel and built-in energy efficiency features.",
    shortDescription: "7.5 kW 400 V three-phase general purpose drive.",
    specifications: { Power: "7.5 kW", Voltage: "380-480 V", Current: "18 A", Enclosure: "IP21" },
    datasheet: true,
  },
  {
    key: "schneider-ic60n",
    site: "global",
    slug: "schneider-acti9-ic60n-mcb-16a",
    partNumber: "A9F53116",
    nsn: "5925-01-587-2210",
    name: "Schneider Acti9 iC60N Miniature Circuit Breaker 16A",
    categoryKey: "com-electrical",
    brandKey: "schneider",
    price: 8.4,
    stock: 2400,
    type: "Circuit Breakers",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["16 A", "Type C", "6 kA"],
    description:
      "Single-pole MCB from the Acti9 iC60N range with C-curve trip characteristic, suitable for distribution boards in commercial and industrial installations.",
    shortDescription: "1P 16 A type C 6 kA miniature circuit breaker.",
    specifications: { Poles: "1P", Current: "16 A", Curve: "C", "Breaking capacity": "6 kA" },
  },
  {
    key: "eaton-xtce032",
    site: "global",
    slug: "eaton-xtce032c10-contactor-32a",
    partNumber: "XTCE032C10",
    name: "Eaton XTCE032C10 Contactor 32A",
    categoryKey: "com-electrical",
    brandKey: "eaton",
    price: 58.2,
    stock: 310,
    type: "Contactors",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["32 A AC-3", "230 V AC coil", "1 NO auxiliary"],
    description:
      "DILM series three-pole contactor with 32 A AC-3 rating, screw terminals and front-mounted auxiliary contact.",
    shortDescription: "32 A three-pole contactor with 230 V AC coil.",
    specifications: {
      "Rated current": "32 A AC-3",
      Coil: "230 V AC",
      Poles: "3",
      Auxiliary: "1 NO",
    },
  },
  {
    key: "parker-pgp511",
    site: "global",
    slug: "parker-pgp511-hydraulic-gear-pump",
    partNumber: "PGP511",
    name: "Parker PGP511 Hydraulic Gear Pump",
    categoryKey: "com-hydraulics",
    brandKey: "parker",
    price: 540,
    stock: 14,
    type: "Hydraulic Pumps",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["Cast iron body", "High pressure", "SAE flange"],
    description:
      "External gear pump for mobile and industrial hydraulic systems. Durable cast iron construction with pressure-balanced wear plates.",
    shortDescription: "Cast iron external gear pump for hydraulic systems.",
    specifications: {
      Displacement: "Up to 40 cc/rev",
      Pressure: "250 bar",
      Body: "Cast iron",
      Mounting: "SAE A",
    },
    crossReferences: ["PGP511A"],
  },
  {
    key: "honeywell-sensepoint",
    site: "global",
    slug: "honeywell-sensepoint-xcd-gas-detector",
    partNumber: "SPXCDALMTX1",
    nsn: "6665-01-621-3390",
    name: "Honeywell Sensepoint XCD Gas Detector",
    categoryKey: "com-safety",
    brandKey: "honeywell",
    price: 890,
    stock: 18,
    type: "Gas Detection",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["Fixed transmitter", "4-20 mA", "ATEX"],
    description:
      "Fixed gas detector transmitter for toxic and flammable gases with local display and 4-20 mA output for plant control systems.",
    shortDescription: "Fixed gas transmitter with local display and 4-20 mA output.",
    specifications: {
      Output: "4-20 mA",
      Display: "LCD",
      Rating: "ATEX / IECEx",
      Supply: "24 V DC",
    },
    datasheet: true,
  },
  {
    key: "fluke-87v",
    site: "global",
    slug: "fluke-87v-industrial-multimeter",
    partNumber: "FLUKE-87V",
    nsn: "6625-01-498-2201",
    name: "Fluke 87V Industrial True-RMS Multimeter",
    categoryKey: "com-electrical",
    brandKey: "fluke",
    price: 465,
    stock: 33,
    type: "Test Instruments",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["True-RMS", "1000 V CAT III", "Temperature"],
    description:
      "Rugged industrial multimeter with True-RMS AC measurements, built-in thermometer and high-resolution frequency measurement.",
    shortDescription: "Industrial True-RMS multimeter with temperature measurement.",
    specifications: {
      "AC/DC volts": "1000 V",
      Current: "10 A",
      "Safety rating": "CAT III 1000 V",
      Display: "6000 counts",
    },
    crossReferences: ["87V/E2"],
  },
  {
    key: "3m-harness",
    site: "global",
    slug: "3m-dbi-sala-fall-arrest-harness",
    partNumber: "1402000",
    nsn: "4240-01-551-8802",
    name: "3M DBI-SALA Delta Fall Arrest Harness",
    categoryKey: "com-safety",
    brandKey: "3m",
    price: 212,
    stock: 76,
    type: "Fall Protection",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["Full body", "Dorsal D-ring", "Universal fit"],
    description:
      "Full-body fall arrest harness with adjustable shoulder, chest and leg straps and a rear dorsal D-ring.",
    shortDescription: "Full-body fall arrest harness with dorsal D-ring.",
    specifications: {
      Size: "Universal",
      "D-ring": "Dorsal",
      Standard: "EN 361",
      Material: "Polyester webbing",
    },
  },
  {
    key: "honeywell-bw",
    site: "uae",
    slug: "honeywell-bw-solo-co-gas-detector",
    partNumber: "BWSOLO-CO",
    name: "Honeywell BW Solo Carbon Monoxide Detector",
    categoryKey: "ae-safety",
    brandKey: "honeywell",
    price: 395,
    stock: 55,
    type: "Gas Detection",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["CO", "Personal monitor", "Rechargeable"],
    description:
      "Single-gas personal detector for carbon monoxide with easy one-button operation and long battery life.",
    shortDescription: "Personal CO monitor with rechargeable battery.",
    specifications: {
      Gas: "Carbon monoxide",
      Alarm: "Audible / visual / vibration",
      Battery: "Rechargeable",
      Rating: "IP66/IP68",
    },
  },
  {
    key: "schneider-nsx250",
    site: "uae",
    slug: "schneider-compact-nsx250-mccb-250a",
    partNumber: "LV431630",
    name: "Schneider Compact NSX250 MCCB 250A",
    categoryKey: "ae-electrical",
    brandKey: "schneider",
    price: 720,
    stock: 22,
    type: "Circuit Breakers",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["250 A", "3-pole", "36 kA"],
    description:
      "Moulded case circuit breaker with thermal-magnetic trip unit for protection of distribution circuits up to 250 A.",
    shortDescription: "3-pole 250 A moulded case circuit breaker.",
    specifications: {
      Poles: "3",
      "Rated current": "250 A",
      "Breaking capacity": "36 kA",
      Trip: "Thermal-magnetic",
    },
    datasheet: true,
  },
  {
    key: "abb-ot63f3",
    site: "uae",
    slug: "abb-ot63f3-isolator-switch",
    partNumber: "OT63F3",
    name: "ABB OT63F3 Load Break Isolator Switch",
    categoryKey: "ae-electrical",
    brandKey: "abb",
    price: 64,
    stock: 130,
    type: "Isolators",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["63 A", "3-pole", "IP20"],
    description:
      "Three-pole load break isolator for safe isolation of distribution circuits, with door-coupling handle option.",
    shortDescription: "63 A three-pole load break isolator switch.",
    specifications: { Current: "63 A", Poles: "3", Standard: "IEC 60947-3", Terminal: "Box clamp" },
  },
  {
    key: "fluke-62max",
    site: "uae",
    slug: "fluke-62-max-plus-infrared-thermometer",
    partNumber: "FLUKE-62MAX+",
    name: "Fluke 62 MAX+ Infrared Thermometer",
    categoryKey: "ae-tools",
    brandKey: "fluke",
    price: 148,
    stock: 64,
    type: "Test Instruments",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["Dual laser", "-30 to 650 C", "IP54"],
    description:
      "Handheld infrared thermometer with dual laser targeting, wide temperature range and dust and water resistance.",
    shortDescription: "Dual-laser infrared thermometer, -30 to 650 C.",
    specifications: { Range: "-30 to 650 C", Accuracy: "+/- 1.0 C", Laser: "Dual", Rating: "IP54" },
  },
  {
    key: "skf-22220",
    site: "uae",
    slug: "skf-22220-e-spherical-roller-bearing",
    partNumber: "SKF-22220-E",
    nsn: "3110-01-602-4491",
    name: "SKF 22220 E Spherical Roller Bearing",
    categoryKey: "ae-spares",
    brandKey: "skf",
    price: 310,
    stock: 24,
    type: "Roller Bearings",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["100 mm bore", "High radial load", "Self-aligning"],
    description:
      "Spherical roller bearing with high load carrying capacity, suitable for misalignment and heavy-duty plant equipment.",
    shortDescription: "100 x 180 x 46 mm spherical roller bearing.",
    specifications: { Bore: "100 mm", "Outside diameter": "180 mm", Width: "46 mm", Design: "E" },
  },
  {
    key: "siemens-3rt2027",
    site: "uae",
    slug: "siemens-3rt2027-1bb40-contactor-32a",
    partNumber: "3RT2027-1BB40",
    name: "Siemens SIRIUS 3RT2027 Contactor 32A",
    categoryKey: "ae-electrical",
    brandKey: "siemens",
    price: 46,
    stock: 190,
    type: "Contactors",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["32 A AC-3", "24 V DC coil", "Screw terminals"],
    description:
      "SIRIUS three-pole power contactor for switching motors and resistive loads, with integrated auxiliary contacts.",
    shortDescription: "32 A three-pole contactor with 24 V DC coil.",
    specifications: {
      "Rated current": "32 A AC-3",
      Coil: "24 V DC",
      Poles: "3",
      Auxiliary: "1 NO + 1 NC",
    },
  },
  {
    key: "3m-peltor",
    site: "uae",
    slug: "3m-peltor-x5-earmuffs",
    partNumber: "X5A",
    name: "3M Peltor X5 Ear Defenders",
    categoryKey: "ae-safety",
    brandKey: "3m",
    price: 39,
    stock: 210,
    type: "Hearing Protection",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["SNR 37 dB", "Headband", "High attenuation"],
    description:
      "High-attenuation ear defenders designed for very noisy industrial environments, with soft sealing rings and a padded headband.",
    shortDescription: "High-attenuation ear defenders with SNR 37 dB.",
    specifications: { SNR: "37 dB", Type: "Headband", Standard: "EN 352-1", Weight: "351 g" },
  },
  {
    key: "parker-filter",
    site: "uae",
    slug: "parker-hydraulic-filter-element",
    partNumber: "937860Q",
    name: "Parker Hydraulic Filter Element",
    categoryKey: "ae-spares",
    brandKey: "parker",
    price: 57.5,
    stock: 88,
    type: "Filters",
    condition: "New",
    stockStatus: "In Stock",
    tags: ["10 micron", "Synthetic media", "Replacement element"],
    description:
      "Replacement hydraulic filter element with synthetic media for high-efficiency contamination control in return line filters.",
    shortDescription: "10 micron synthetic hydraulic filter element.",
    specifications: {
      Rating: "10 micron",
      Media: "Synthetic",
      "Collapse pressure": "210 bar",
      Seal: "Nitrile",
    },
  },
];

interface BlogSeed {
  site: SiteKey;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  status: PublishState;
  daysAgo: number;
}

const BLOGS: BlogSeed[] = [
  {
    site: "global",
    slug: "how-to-cross-reference-obsolete-industrial-part-numbers",
    title: "How to cross-reference obsolete industrial part numbers",
    excerpt:
      "A practical checklist for matching legacy part numbers to current equivalents without guessing on form, fit or function.",
    status: "PUBLISHED",
    daysAgo: 5,
    content: [
      "Obsolete part numbers are one of the most common blockers in maintenance and MRO purchasing. A legacy number may have been superseded several times, or it may only exist in an old bill of materials.",
      "",
      "Start with the physical details: bore, outside diameter, width, voltage, current rating, thread and mounting pattern. Cross-reference tools are useful, but the original datasheet is still the best source of truth.",
      "",
      "Next, confirm the manufacturer's supersession path. A replacement should match the critical dimensions and performance ratings, not just the connector or housing.",
      "",
      "At NegBuy we check every cross-reference against the manufacturer catalogue before quoting. If a direct replacement is not available, our sourcing desk can propose an equivalent and flag the differences for your engineering team.",
    ].join("\n"),
  },
  {
    site: "global",
    slug: "buying-surplus-plc-modules-safely",
    title: "Buying surplus PLC modules safely: what to check",
    excerpt:
      "Surplus automation stock can cut lead times and cost, provided you verify provenance, firmware and warranty.",
    status: "PUBLISHED",
    daysAgo: 11,
    content: [
      "Surplus PLC modules are a strong option when a production line is down and the OEM lead time is measured in weeks. The savings are real, but so are the risks.",
      "",
      "Ask for photos of the actual unit, including the label and any firmware stickers. Check that the part number, hardware revision and firmware version match your project.",
      "",
      "Confirm the warranty terms and the returns process before ordering. A reputable surplus supplier will test the module and provide a DOA guarantee.",
      "",
      "NegBuy sources surplus automation from plant closures and authorized distributors, and every module is checked before dispatch.",
    ].join("\n"),
  },
  {
    site: "global",
    slug: "negbuy-expands-uae-sourcing-desk",
    title: "NegBuy expands its UAE sourcing desk",
    excerpt:
      "Our Dubai team now supports same-day quotes on switchgear, PPE and spare parts for Gulf projects.",
    status: "DRAFT",
    daysAgo: 1,
    content: [
      "We are expanding our Middle East operations with a dedicated sourcing desk in Dubai. The team supports customers across the UAE, Saudi Arabia and Oman.",
      "",
      "The desk focuses on switchgear, safety equipment and critical spare parts, with local stock for fast dispatch.",
    ].join("\n"),
  },
  {
    site: "uae",
    slug: "planning-ppe-stock-for-summer-shutdowns",
    title: "Planning PPE stock for summer shutdowns in the Gulf",
    excerpt:
      "Shutdown season puts pressure on PPE supply. Here is how maintenance planners can stay ahead of demand.",
    status: "PUBLISHED",
    daysAgo: 3,
    content: [
      "Summer shutdowns compress a large amount of maintenance work into a short window. PPE demand spikes at the same time, and popular sizes can run out quickly.",
      "",
      "Build a consumption estimate per technician, add a buffer for contractors, and confirm gas detector calibration certificates before mobilisation.",
      "",
      "NegBuy UAE holds local stock of harnesses, ear defenders and portable gas detectors so orders can be dispatched the same day.",
    ].join("\n"),
  },
  {
    site: "uae",
    slug: "same-day-quotes-on-switchgear-and-breakers",
    title: "New: same-day quotes on switchgear and breakers",
    excerpt: "Send a breaker list before noon and our Dubai desk will return pricing the same day.",
    status: "DRAFT",
    daysAgo: 0,
    content: [
      "We are piloting a same-day quotation service for switchgear and circuit breakers in the UAE.",
      "",
      "Share your breaker schedule with ratings, pole counts and breaking capacity, and our team will confirm stock and pricing before the end of the business day.",
    ].join("\n"),
  },
];

interface PageSeed {
  site: SiteKey;
  path: string;
  title: string;
  description: string;
}

const PAGES: PageSeed[] = [
  {
    site: "global",
    path: "/",
    title: "NegBuy | Industrial Parts and Components Marketplace",
    description:
      "Source bearings, automation, electrical and safety parts from leading brands with fast quotes and global shipping.",
  },
  {
    site: "global",
    path: "/about",
    title: "About NegBuy",
    description:
      "NegBuy connects maintenance and procurement teams with hard-to-find industrial parts and a responsive sourcing desk.",
  },
  {
    site: "global",
    path: "/contact",
    title: "Contact NegBuy",
    description:
      "Talk to our sales or purchasing team for quotations, supplier offers and order support.",
  },
  {
    site: "global",
    path: "/shipping",
    title: "Shipping and Returns",
    description:
      "Delivery options, lead times and returns information for orders placed with NegBuy.",
  },
  {
    site: "uae",
    path: "/",
    title: "NegBuy UAE | Industrial Supplies and Safety Equipment",
    description:
      "Local stock and same-day quotes on switchgear, PPE, tools and spare parts for projects across the Gulf.",
  },
  {
    site: "uae",
    path: "/about",
    title: "About NegBuy UAE",
    description:
      "Our Dubai sourcing desk supports contractors, facilities teams and industrial buyers across the Middle East.",
  },
  {
    site: "uae",
    path: "/contact",
    title: "Contact NegBuy UAE",
    description: "Reach the Dubai sales and purchasing desk for quotations and order support.",
  },
];

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const now = new Date();

  try {
    const superAdmin = await prisma.user.findFirst({
      where: { isSuperAdmin: true },
      select: { id: true, email: true },
    });
    if (!superAdmin) {
      throw new Error("No super-admin found. Run `pnpm db:seed` before `pnpm db:seed:demo`.");
    }

    const passwordHash = await hash(DEMO_PASSWORD, 12);

    /* ---------------------------------- Users ---------------------------------- */
    const userIds = {} as Record<UserKey, string>;
    for (const user of USERS) {
      const saved = await prisma.user.upsert({
        where: { email: user.email },
        create: {
          name: user.name,
          email: user.email,
          phone: user.phone,
          passwordHash: user.pending ? null : passwordHash,
          status: user.pending ? "PENDING" : "ACTIVE",
          emailVerifiedAt: user.pending ? null : now,
          createdById: superAdmin.id,
        },
        update: {
          name: user.name,
          phone: user.phone,
          status: user.pending ? "PENDING" : "ACTIVE",
          emailVerifiedAt: user.pending ? null : now,
        },
        select: { id: true },
      });
      userIds[user.key] = saved.id;

      for (const membership of user.memberships) {
        await prisma.moduleMembership.upsert({
          where: { userId_module: { userId: saved.id, module: membership.module } },
          create: { userId: saved.id, ...membership },
          update: { role: membership.role },
        });
      }
    }

    const crmAdminId = userIds.crmAdmin;

    /* ---------------------------------- Teams ---------------------------------- */
    const teamIds = {} as Record<TeamKey, string>;
    for (const key of Object.keys(TEAM_NAMES) as TeamKey[]) {
      const name = TEAM_NAMES[key];
      const team = await prisma.team.upsert({
        where: { name },
        create: {
          name,
          department: TEAM_DEPARTMENTS[key],
          leaderId: userIds[TEAM_LEADERS[key]],
          adminId: crmAdminId,
          isActive: true,
        },
        update: {
          department: TEAM_DEPARTMENTS[key],
          leaderId: userIds[TEAM_LEADERS[key]],
          adminId: crmAdminId,
          isActive: true,
        },
        select: { id: true },
      });
      teamIds[key] = team.id;

      for (const memberKey of TEAM_MEMBERS[key]) {
        await prisma.teamMember.upsert({
          where: { teamId_userId: { teamId: team.id, userId: userIds[memberKey] } },
          create: { teamId: team.id, userId: userIds[memberKey] },
          update: {},
        });
      }
    }

    /* -------------------------------- Templates -------------------------------- */
    for (const template of DEMO_TEMPLATES) {
      await prisma.emailTemplate.upsert({
        where: { name: template.name },
        create: { ...template, isDefault: false },
        update: {
          subject: template.subject,
          body: template.body,
          department: template.department,
          isDefault: false,
        },
      });
    }

    /* -------------------------------- Websites --------------------------------- */
    const WEBSITES: Array<{
      key: SiteKey;
      domain: string;
      title: string;
      metaDescription: string;
      logoUrl: string;
      isActive: boolean;
    }> = [
      {
        key: "global",
        domain: "negbuy.com",
        title: "NegBuy Global",
        metaDescription:
          "Industrial parts marketplace for bearings, automation, electrical and safety components. Request a quote from the NegBuy sourcing team.",
        logoUrl: placeholder(128, 128, "NB", "0f766e"),
        isActive: true,
      },
      {
        key: "uae",
        domain: "negbuy.ae",
        title: "NegBuy UAE",
        metaDescription:
          "Local stock and same-day quotes on switchgear, PPE, tools and spare parts for projects across the UAE and Gulf.",
        logoUrl: placeholder(128, 128, "NB AE", "1d4ed8"),
        isActive: true,
      },
    ];

    const websiteIds = {} as Record<SiteKey, string>;
    for (const site of WEBSITES) {
      const website = await prisma.website.upsert({
        where: { domain: site.domain },
        create: {
          domain: site.domain,
          title: site.title,
          metaDescription: site.metaDescription,
          logoUrl: site.logoUrl,
          logoPublicId: null,
          isActive: site.isActive,
        },
        update: {
          title: site.title,
          metaDescription: site.metaDescription,
          logoUrl: site.logoUrl,
          logoPublicId: null,
          isActive: site.isActive,
        },
        select: { id: true },
      });
      websiteIds[site.key] = website.id;
    }

    /* --------------------------- Mailboxes and contact ------------------------- */
    const MAILBOXES: Array<{ address: string; site: SiteKey; department: Department }> = [
      { address: "sales@negbuy.com", site: "global", department: "SALES" },
      { address: "purchase@negbuy.com", site: "global", department: "PURCHASE" },
      { address: "sales@negbuy.ae", site: "uae", department: "SALES" },
      { address: "purchase@negbuy.ae", site: "uae", department: "PURCHASE" },
    ];
    for (const mailbox of MAILBOXES) {
      await prisma.mailbox.upsert({
        where: { address: mailbox.address },
        create: {
          websiteId: websiteIds[mailbox.site],
          address: mailbox.address,
          department: mailbox.department,
        },
        update: {
          websiteId: websiteIds[mailbox.site],
          department: mailbox.department,
        },
      });
    }

    const CONTACTS: Array<{
      id: string;
      site: SiteKey;
      type: ContactType;
      label: string;
      value: string;
    }> = [
      {
        id: "demo_contact_com_email_sales",
        site: "global",
        type: "EMAIL",
        label: "Sales",
        value: "sales@negbuy.com",
      },
      {
        id: "demo_contact_com_email_purchase",
        site: "global",
        type: "EMAIL",
        label: "Purchasing",
        value: "purchase@negbuy.com",
      },
      {
        id: "demo_contact_com_phone_uk",
        site: "global",
        type: "PHONE",
        label: "UK office",
        value: "+44 20 7946 0958",
      },
      {
        id: "demo_contact_com_phone_us",
        site: "global",
        type: "PHONE",
        label: "US desk",
        value: "+1 312 555 0147",
      },
      {
        id: "demo_contact_ae_email_sales",
        site: "uae",
        type: "EMAIL",
        label: "Sales",
        value: "sales@negbuy.ae",
      },
      {
        id: "demo_contact_ae_email_purchase",
        site: "uae",
        type: "EMAIL",
        label: "Purchasing",
        value: "purchase@negbuy.ae",
      },
      {
        id: "demo_contact_ae_phone",
        site: "uae",
        type: "PHONE",
        label: "Dubai office",
        value: "+971 4 555 0182",
      },
    ];
    for (const contact of CONTACTS) {
      await prisma.contactPoint.upsert({
        where: { id: contact.id },
        create: {
          id: contact.id,
          websiteId: websiteIds[contact.site],
          type: contact.type,
          label: contact.label,
          value: contact.value,
        },
        update: {
          websiteId: websiteIds[contact.site],
          type: contact.type,
          label: contact.label,
          value: contact.value,
        },
      });
    }

    const SOCIALS: Array<{ id: string; site: SiteKey; platform: string; url: string }> = [
      {
        id: "demo_social_com_linkedin",
        site: "global",
        platform: "LinkedIn",
        url: "https://www.linkedin.com/company/negbuy",
      },
      { id: "demo_social_com_x", site: "global", platform: "X", url: "https://x.com/negbuy" },
      {
        id: "demo_social_com_facebook",
        site: "global",
        platform: "Facebook",
        url: "https://www.facebook.com/negbuy",
      },
      {
        id: "demo_social_ae_linkedin",
        site: "uae",
        platform: "LinkedIn",
        url: "https://www.linkedin.com/company/negbuy-uae",
      },
      {
        id: "demo_social_ae_instagram",
        site: "uae",
        platform: "Instagram",
        url: "https://www.instagram.com/negbuyuae",
      },
    ];
    for (const social of SOCIALS) {
      await prisma.socialAccount.upsert({
        where: { id: social.id },
        create: {
          id: social.id,
          websiteId: websiteIds[social.site],
          platform: social.platform,
          url: social.url,
        },
        update: {
          websiteId: websiteIds[social.site],
          platform: social.platform,
          url: social.url,
        },
      });
    }

    const ADDRESSES: Array<{
      id: string;
      site: SiteKey;
      label: string;
      line1: string;
      line2?: string;
      city: string;
      state?: string;
      postalCode?: string;
      country: string;
    }> = [
      {
        id: "demo_address_com_hq",
        site: "global",
        label: "Head Office",
        line1: "Unit 12, Riverside Business Park",
        line2: "Farnham Road",
        city: "London",
        state: "Greater London",
        postalCode: "SE1 7TP",
        country: "United Kingdom",
      },
      {
        id: "demo_address_com_us",
        site: "global",
        label: "US Distribution Hub",
        line1: "4800 Industrial Drive",
        city: "Chicago",
        state: "IL",
        postalCode: "60632",
        country: "United States",
      },
      {
        id: "demo_address_ae_office",
        site: "uae",
        label: "Dubai Office",
        line1: "Bay Square Building 6",
        line2: "Business Bay",
        city: "Dubai",
        state: "Dubai",
        postalCode: "00000",
        country: "United Arab Emirates",
      },
    ];
    for (const address of ADDRESSES) {
      await prisma.address.upsert({
        where: { id: address.id },
        create: {
          id: address.id,
          websiteId: websiteIds[address.site],
          label: address.label,
          line1: address.line1,
          line2: address.line2 ?? null,
          city: address.city,
          state: address.state ?? null,
          postalCode: address.postalCode ?? null,
          country: address.country,
        },
        update: {
          websiteId: websiteIds[address.site],
          label: address.label,
          line1: address.line1,
          line2: address.line2 ?? null,
          city: address.city,
          state: address.state ?? null,
          postalCode: address.postalCode ?? null,
          country: address.country,
        },
      });
    }

    /* ------------------------------- Categories -------------------------------- */
    const categoryIds = {} as Record<string, string>;
    for (const category of CATEGORIES) {
      const saved = await prisma.category.upsert({
        where: {
          websiteId_slug: { websiteId: websiteIds[category.site], slug: category.slug },
        },
        create: {
          websiteId: websiteIds[category.site],
          name: category.name,
          slug: category.slug,
          group: category.group,
          description: category.description,
          partCount: 0,
          image: placeholder(600, 400, category.name, "0f766e"),
          imagePublicId: null,
          icon: category.icon,
          features: category.features,
        },
        update: {
          name: category.name,
          group: category.group,
          description: category.description,
          image: placeholder(600, 400, category.name, "0f766e"),
          imagePublicId: null,
          icon: category.icon,
          features: category.features,
        },
        select: { id: true },
      });
      categoryIds[category.key] = saved.id;
    }

    /* --------------------------------- Brands ---------------------------------- */
    const brandIds = {} as Record<string, string>;
    for (const brand of BRANDS) {
      const categoryList = [
        ...new Set(brand.categoryKeys.map((key) => categoryIds[key]).filter(Boolean)),
      ];
      const saved = await prisma.brand.upsert({
        where: { name: brand.name },
        create: {
          name: brand.name,
          slug: brand.slug,
          group: brand.group,
          description: brand.description,
          categories: categoryList,
          aliases: brand.aliases,
        },
        update: {
          slug: brand.slug,
          group: brand.group,
          description: brand.description,
          categories: categoryList,
          aliases: brand.aliases,
        },
        select: { id: true },
      });
      brandIds[brand.key] = saved.id;
    }

    /* -------------------------------- Products --------------------------------- */
    const datasheetUrl = "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf";
    for (const product of PRODUCTS) {
      const websiteId = websiteIds[product.site];
      const categoryId = categoryIds[product.categoryKey];
      const brandId = brandIds[product.brandKey];
      if (!categoryId || !brandId) throw new Error(`Missing refs for product ${product.key}`);

      const data = {
        categoryId,
        brandId,
        partNumber: product.partNumber,
        nsn: product.nsn ?? null,
        cage: product.cage ?? null,
        description: product.description,
        shortDescription: product.shortDescription,
        recordDescription: product.description,
        displayTitle: product.name,
        fsg: null,
        fsc: null,
        type: product.type,
        typeSlug: product.type.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        manufacturer: BRANDS.find((brand) => brand.key === product.brandKey)?.name ?? null,
        condition: product.condition,
        stockStatus: product.stockStatus,
        quantityAvailable: product.stock,
        unitPrice: product.price,
        currency: product.site === "uae" ? "AED" : "USD",
        datasheetUrl: product.datasheet ? datasheetUrl : null,
        datasheetPublicId: null,
        imageUrl: placeholder(600, 400, product.partNumber, "0f172a"),
        imagePublicId: null,
        keywords: product.tags.join(", ").toLowerCase(),
        crossReferences: product.crossReferences ?? [],
        tags: product.tags,
        aliases: product.crossReferences ?? [],
        specifications: product.specifications,
      };

      await prisma.product.upsert({
        where: { websiteId_slug: { websiteId, slug: product.slug } },
        create: { websiteId, slug: product.slug, ...data },
        update: data,
      });
    }

    // Keep category part counts and brand website links/counts in sync with the seeded catalogue.
    for (const category of CATEGORIES) {
      const id = categoryIds[category.key];
      if (!id) continue;
      const count = await prisma.product.count({ where: { categoryId: id } });
      await prisma.category.update({ where: { id }, data: { partCount: count } });
    }

    const siteKeys: SiteKey[] = ["global", "uae"];
    for (const brand of BRANDS) {
      const brandId = brandIds[brand.key];
      if (!brandId) continue;
      for (const siteKey of siteKeys) {
        const websiteId = websiteIds[siteKey];
        const count = await prisma.product.count({ where: { brandId, websiteId } });
        if (count === 0) continue;
        await prisma.brandWebsite.upsert({
          where: { brandId_websiteId: { brandId, websiteId } },
          create: { brandId, websiteId, count },
          update: { count },
        });
      }
    }

    /* --------------------------------- Blogs ----------------------------------- */
    for (const blog of BLOGS) {
      const websiteId = websiteIds[blog.site];
      const publishedAt =
        blog.status === "PUBLISHED" ? new Date(now.getTime() - blog.daysAgo * DAY_MS) : null;
      const data = {
        title: blog.title,
        excerpt: blog.excerpt,
        content: blog.content,
        coverUrl: placeholder(1200, 630, "NegBuy Insight", "0f766e"),
        coverPublicId: null,
        status: blog.status,
        publishedAt,
      };
      await prisma.blog.upsert({
        where: { websiteId_slug: { websiteId, slug: blog.slug } },
        create: { websiteId, slug: blog.slug, ...data },
        update: data,
      });
    }

    /* --------------------------------- Pages ----------------------------------- */
    for (const page of PAGES) {
      const websiteId = websiteIds[page.site];
      const data = {
        title: page.title,
        description: page.description,
        ogImage: placeholder(1200, 630, "NegBuy", "1e293b"),
      };
      await prisma.pageMeta.upsert({
        where: { websiteId_path: { websiteId, path: page.path } },
        create: { websiteId, path: page.path, ...data },
        update: data,
      });
    }

    /* --------------------------------- Emails ---------------------------------- */
    for (const [index, email] of EMAILS.entries()) {
      const websiteId = websiteIds[email.site];
      const teamId = email.team ? teamIds[email.team] : null;
      const assigneeId = email.assignee ? userIds[email.assignee] : null;
      const toAddress = mailboxFor(email.site, email.department);
      const receivedAt = new Date(
        now.getTime() - email.daysAgo * DAY_MS - ((index % 8) + 1) * 60 * 60 * 1000,
      );
      const { textBody, htmlBody } = bodyParts(email.fromName, email.message);

      const data = {
        websiteId,
        source: email.source ?? ("INBOUND" as EmailSource),
        messageId: `<${email.id}@negbuy.example>`,
        fromAddress: email.fromEmail,
        fromName: email.fromName,
        toAddress,
        subject: email.subject,
        textBody,
        htmlBody,
        category: email.category,
        department: email.department,
        label: email.label,
        leadStatus: email.leadStatus ?? null,
        teamId,
        assigneeId,
        receivedAt,
      };
      await prisma.email.upsert({
        where: { id: email.id },
        create: { id: email.id, ...data },
        update: data,
      });

      if (teamId && email.team) {
        const assignmentId = `${email.id}_assign_1`;
        const assignment = {
          emailId: email.id,
          teamId,
          assigneeId,
          assignedById: userIds[TEAM_LEADERS[email.team]],
          createdAt: new Date(receivedAt.getTime() + 30 * 60 * 1000),
        };
        await prisma.assignment.upsert({
          where: { id: assignmentId },
          create: { id: assignmentId, ...assignment },
          update: assignment,
        });
      }

      if (email.reply) {
        const replyId = `${email.id}_reply_1`;
        const reply = {
          parentEmailId: email.id,
          sentById: userIds[email.reply.by],
          toAddress: email.fromEmail,
          subject: `Re: ${email.subject}`,
          body: email.reply.body,
          resendId: null,
          createdAt: new Date(receivedAt.getTime() + 60 * 60 * 1000),
        };
        await prisma.outboundEmail.upsert({
          where: { id: replyId },
          create: { id: replyId, ...reply },
          update: reply,
        });
      }
    }

    /* --------------------------------- Tasks ----------------------------------- */
    for (const task of TASKS) {
      const dueAt = new Date(now.getTime() + task.dueInDays * DAY_MS);
      dueAt.setUTCHours(12, 0, 0, 0);
      const createdAt = new Date(now.getTime() - task.createdDaysAgo * DAY_MS);
      const data = {
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        dueAt,
        assigneeId: userIds[task.assignee],
        createdById: userIds[task.createdBy],
        teamId: teamIds[task.team],
        emailId: task.emailId ?? null,
        createdAt,
      };
      await prisma.task.upsert({
        where: { id: task.id },
        create: { id: task.id, ...data },
        update: data,
      });
    }

    /* ----------------------------------- HRMS ---------------------------------- */
    const hrmsDepartments = [
      { key: "people", name: "People Operations", code: "HR", description: "Human resources and talent" },
      { key: "engineering", name: "Engineering", code: "ENG", description: "Product engineering" },
      { key: "sales", name: "Sales", code: "SALES", description: "Revenue and account management" },
      { key: "operations", name: "Operations", code: "OPS", description: "Fulfilment and support" },
    ];
    const departmentIds: Record<string, string> = {};
    for (const dept of hrmsDepartments) {
      const row = await prisma.hrDepartment.upsert({
        where: { name: dept.name },
        create: { name: dept.name, code: dept.code, description: dept.description },
        update: { code: dept.code, description: dept.description },
        select: { id: true },
      });
      departmentIds[dept.key] = row.id;
    }

    const hrmsDesignations = [
      { key: "hrManager", title: "HR Manager", level: "L6", department: "people" },
      { key: "opsManager", title: "Operations Manager", level: "L6", department: "operations" },
      { key: "engManager", title: "Engineering Manager", level: "L6", department: "engineering" },
      { key: "salesManager", title: "Sales Manager", level: "L6", department: "sales" },
      { key: "softwareEngineer", title: "Software Engineer", level: "L3", department: "engineering" },
      { key: "frontendEngineer", title: "Frontend Engineer", level: "L3", department: "engineering" },
      { key: "salesExecutive", title: "Sales Executive", level: "L2", department: "sales" },
      { key: "operationsExecutive", title: "Operations Executive", level: "L2", department: "operations" },
      { key: "supportAnalyst", title: "Support Analyst", level: "L2", department: "operations" },
    ];
    const designationIds: Record<string, string> = {};
    for (const des of hrmsDesignations) {
      const departmentId = departmentIds[des.department];
      const row = await prisma.hrDesignation.upsert({
        where: { title_departmentId: { title: des.title, departmentId } },
        create: { title: des.title, level: des.level, departmentId },
        update: { level: des.level },
        select: { id: true },
      });
      designationIds[des.key] = row.id;
    }

    const hrmsLeaveTypes = [
      { code: "ANNUAL", name: "Annual Leave", annualQuota: 24, carryForwardMax: 5, maxConsecutiveDays: 15, isPaid: true },
      { code: "SICK", name: "Sick Leave", annualQuota: 10, carryForwardMax: 0, maxConsecutiveDays: 5, requiresDocument: true, isPaid: true },
      { code: "CASUAL", name: "Casual Leave", annualQuota: 6, carryForwardMax: 0, maxConsecutiveDays: 3, isPaid: true },
      { code: "PARENTAL", name: "Parental Leave", annualQuota: 20, carryForwardMax: 0, maxConsecutiveDays: 20, requiresDocument: true, isPaid: true },
      { code: "COMPASSIONATE", name: "Compassionate Leave", annualQuota: 5, carryForwardMax: 0, maxConsecutiveDays: 5, isPaid: true },
      { code: "UNPAID", name: "Unpaid Leave", annualQuota: 0, carryForwardMax: 0, maxConsecutiveDays: 30, isPaid: false },
    ];
    const leaveTypeIds: Record<string, string> = {};
    for (const type of hrmsLeaveTypes) {
      const row = await prisma.hrLeaveType.upsert({
        where: { code: type.code },
        create: type,
        update: { name: type.name, annualQuota: type.annualQuota, carryForwardMax: type.carryForwardMax, maxConsecutiveDays: type.maxConsecutiveDays, requiresDocument: type.requiresDocument ?? false, isPaid: type.isPaid },
        select: { id: true },
      });
      leaveTypeIds[type.code] = row.id;
    }

    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const dateShift = (days: number) => new Date(todayStart.getTime() + days * DAY_MS);
    const dateOnly = (value: string) => new Date(`${value}T00:00:00.000Z`);

    const hrmsShifts = [
      { name: "General Shift", startTime: "09:00", endTime: "18:00", graceMinutes: 10, weeklyOffDays: [0, 6] },
      { name: "Morning Shift", startTime: "07:00", endTime: "15:00", graceMinutes: 5, weeklyOffDays: [0, 6] },
      { name: "Evening Shift", startTime: "14:00", endTime: "22:00", graceMinutes: 10, weeklyOffDays: [0] },
    ];
    const shiftIds: Record<string, string> = {};
    for (const shift of hrmsShifts) {
      const row = await prisma.hrShift.upsert({
        where: { name: shift.name },
        create: shift,
        update: { startTime: shift.startTime, endTime: shift.endTime, graceMinutes: shift.graceMinutes, weeklyOffDays: shift.weeklyOffDays },
        select: { id: true },
      });
      shiftIds[shift.name] = row.id;
    }

    for (const holiday of [
      { name: "Christmas Day", date: "2026-12-25", location: "ALL" },
      { name: "New Year's Day", date: "2027-01-01", location: "ALL" },
      { name: "Republic Day", date: "2027-01-26", location: "IN" },
      { name: "Eid Al Fitr", date: "2027-03-10", location: "AE" },
    ]) {
      const date = dateOnly(holiday.date);
      await prisma.hrHoliday.upsert({
        where: { date_location: { date, location: holiday.location } },
        create: { name: holiday.name, date, location: holiday.location, createdById: crmAdminId },
        update: { name: holiday.name },
      });
    }

    const employeeSeeds = [
      { key: "ayesha", code: "EMP-0001", first: "Ayesha", last: "Khan", email: "ayesha.khan@negbuy.example", user: "crmAdmin", dept: "people", des: "hrManager", manager: null, status: "CONFIRMED" as const, join: "2022-01-10", location: "London" },
      { key: "sara", code: "EMP-0002", first: "Sara", last: "Malik", email: "sara.malik@negbuy.example", user: "cmsAdmin", dept: "operations", des: "supportAnalyst", manager: "ayesha", status: "CONFIRMED" as const, join: "2023-03-01", location: "London" },
      { key: "omar", code: "EMP-0003", first: "Omar", last: "Farooq", email: "omar.farooq@negbuy.example", user: "omar", dept: "engineering", des: "engManager", manager: "ayesha", status: "CONFIRMED" as const, join: "2021-06-15", location: "London" },
      { key: "fatima", code: "EMP-0004", first: "Fatima", last: "Noor", email: "fatima.noor@negbuy.example", user: "fatima", dept: "sales", des: "salesManager", manager: "ayesha", status: "CONFIRMED" as const, join: "2022-09-05", location: "Dubai" },
      { key: "bilal", code: "EMP-0005", first: "Bilal", last: "Ahmed", email: "bilal.ahmed@negbuy.example", user: "bilal", dept: "operations", des: "opsManager", manager: "ayesha", status: "CONFIRMED" as const, join: "2022-02-20", location: "London" },
      { key: "hamza", code: "EMP-0006", first: "Hamza", last: "Tariq", email: "hamza.tariq@negbuy.example", user: "hamza", dept: "engineering", des: "softwareEngineer", manager: "omar", status: "PROBATION" as const, join: "2026-11-02", location: "London" },
      { key: "zainab", code: "EMP-0007", first: "Zainab", last: "Ali", email: "zainab.ali@negbuy.example", user: "zainab", dept: "engineering", des: "frontendEngineer", manager: "omar", status: "ACTIVE" as const, join: "2025-04-14", location: "London" },
      { key: "usman", code: "EMP-0008", first: "Usman", last: "Sheikh", email: "usman.sheikh@negbuy.example", user: "usman", dept: "sales", des: "salesExecutive", manager: "fatima", status: "ACTIVE" as const, join: "2025-08-01", location: "Dubai" },
      { key: "hira", code: "EMP-0009", first: "Hira", last: "Siddiqui", email: "hira.siddiqui@negbuy.example", user: "hira", dept: "operations", des: "operationsExecutive", manager: "bilal", status: "CONFIRMED" as const, join: "2024-01-22", location: "London" },
      { key: "danish", code: "EMP-0010", first: "Danish", last: "Raza", email: "danish.raza@negbuy.example", user: "danish", dept: "operations", des: "supportAnalyst", manager: "bilal", status: "ACTIVE" as const, join: "2025-10-06", location: "London" },
    ];
    const employeeIds: Record<string, string> = {};
    for (const emp of employeeSeeds) {
      const data = {
        firstName: emp.first,
        lastName: emp.last,
        workEmail: emp.email,
        personalEmail: `${emp.first.toLowerCase()}.${emp.last.toLowerCase()}@example.com`,
        phone: "+44 20 7946 0199",
        userId: userIds[emp.user as UserKey],
        departmentId: departmentIds[emp.dept],
        designationId: designationIds[emp.des],
        managerId: emp.manager ? employeeIds[emp.manager] : null,
        location: emp.location,
        status: emp.status,
        joinDate: dateOnly(emp.join),
        employmentType: "FULL_TIME" as const,
        probationEndDate: emp.status === "PROBATION" ? dateShift(20) : null,
        confirmationDate: emp.status === "CONFIRMED" ? dateOnly(emp.join) : null,
        bankName: "NegBuy Demo Bank",
        bankAccountNumber: `00012345${emp.code.slice(-2)}`,
        bankIfsc: "NGBK0000123",
        taxId: `TAX-${emp.code.slice(-4)}`,
        nationalId: `NID-${emp.code.slice(-4)}`,
        emergencyContactName: "Emergency Contact",
        emergencyRelation: "SPOUSE",
        emergencyContactPhone: "+44 20 7946 0188",
        createdById: crmAdminId,
        updatedById: crmAdminId,
      };
      const row = await prisma.hrEmployee.upsert({
        where: { employeeCode: emp.code },
        create: { employeeCode: emp.code, ...data },
        update: data,
        select: { id: true },
      });
      employeeIds[emp.key] = row.id;
    }

    for (const year of [2026, 2027]) {
      for (const emp of employeeSeeds) {
        for (const type of hrmsLeaveTypes) {
          await prisma.hrLeaveBalance.upsert({
            where: { employeeId_leaveTypeId_year: { employeeId: employeeIds[emp.key], leaveTypeId: leaveTypeIds[type.code], year } },
            create: { employeeId: employeeIds[emp.key], leaveTypeId: leaveTypeIds[type.code], year, entitled: type.annualQuota },
            update: {},
          });
        }
      }
    }
    const usedByEmployee: Record<string, Record<string, number>> = {
      zainab: { ANNUAL: 3 },
      hamza: { SICK: 1 },
      usman: { ANNUAL: 5, CASUAL: 1 },
      hira: { ANNUAL: 8 },
    };
    for (const [empKey, usedMap] of Object.entries(usedByEmployee)) {
      for (const [code, used] of Object.entries(usedMap)) {
        await prisma.hrLeaveBalance.updateMany({
          where: { employeeId: employeeIds[empKey], leaveTypeId: leaveTypeIds[code], year: 2026 },
          data: { used },
        });
      }
    }

    const attendanceStatuses = ["PRESENT", "PRESENT", "PRESENT", "LATE", "REMOTE"] as const;
    for (const emp of employeeSeeds) {
      for (let offset = 0; offset < 5; offset += 1) {
        const date = dateShift(-offset);
        const dow = date.getUTCDay();
        if (dow === 0 || dow === 6) continue;
        await prisma.hrAttendance.upsert({
          where: { employeeId_date: { employeeId: employeeIds[emp.key], date } },
          create: {
            employeeId: employeeIds[emp.key],
            date,
            status: attendanceStatuses[offset],
            checkIn: attendanceStatuses[offset] === "LATE" ? "09:25" : "09:02",
            checkOut: "18:05",
            lateMinutes: attendanceStatuses[offset] === "LATE" ? 15 : 0,
            source: offset === 0 ? "BIOMETRIC" : "MANUAL",
            recordedById: crmAdminId,
          },
          update: {},
        });
      }
      const tomorrow = dateShift(1);
      await prisma.hrRosterEntry.upsert({
        where: { employeeId_date: { employeeId: employeeIds[emp.key], date: tomorrow } },
        create: {
          employeeId: employeeIds[emp.key],
          shiftId: shiftIds[emp.key === "usman" || emp.key === "fatima" ? "Morning Shift" : "General Shift"],
          date: tomorrow,
          createdById: crmAdminId,
        },
        update: {},
      });
    }

    if ((await prisma.hrLeaveRequest.count()) === 0) {
      const pendingStart = dateShift(7);
      const pendingEnd = dateShift(8);
      const pending = await prisma.hrLeaveRequest.create({
        data: {
          employeeId: employeeIds.hamza,
          leaveTypeId: leaveTypeIds.ANNUAL,
          startDate: pendingStart,
          endDate: pendingEnd,
          days: 2,
          reason: "Family event",
          status: "PENDING",
          currentLevel: 1,
          totalLevels: 2,
          createdById: userIds.hamza,
          approvals: {
            create: [
              { level: 1, approverId: userIds.omar },
              { level: 2, approverId: null },
            ],
          },
        },
      });
      void pending;

      const approvedStart = dateShift(-9);
      const approvedEnd = dateShift(-8);
      await prisma.hrLeaveRequest.create({
        data: {
          employeeId: employeeIds.zainab,
          leaveTypeId: leaveTypeIds.SICK,
          startDate: approvedStart,
          endDate: approvedEnd,
          days: 2,
          reason: "Flu recovery",
          status: "APPROVED",
          currentLevel: 2,
          totalLevels: 2,
          createdById: userIds.zainab,
          approvals: {
            create: [
              { level: 1, approverId: userIds.omar, decision: "APPROVED", decidedAt: dateShift(-10) },
              { level: 2, approverId: userIds.crmAdmin, decision: "APPROVED", decidedAt: dateShift(-10) },
            ],
          },
        },
      });

      await prisma.hrLeaveRequest.create({
        data: {
          employeeId: employeeIds.usman,
          leaveTypeId: leaveTypeIds.CASUAL,
          startDate: dateShift(3),
          endDate: dateShift(3),
          days: 1,
          reason: "Personal errand",
          status: "PENDING",
          currentLevel: 1,
          totalLevels: 2,
          createdById: userIds.usman,
          approvals: {
            create: [
              { level: 1, approverId: userIds.fatima },
              { level: 2, approverId: null },
            ],
          },
        },
      });
    }

    if ((await prisma.hrRegularizationRequest.count()) === 0) {
      await prisma.hrRegularizationRequest.create({
        data: {
          employeeId: employeeIds.hamza,
          date: dateShift(-1),
          requestedStatus: "PRESENT",
          reason: "Biometric device was offline when I arrived",
          status: "PENDING",
        },
      });
    }

    const monday = new Date(todayStart);
    const dow = monday.getUTCDay();
    monday.setUTCDate(monday.getUTCDate() + (dow === 0 ? -6 : 1 - dow));
    const timesheetSeeds = [
      { employee: "hamza", status: "DRAFT" as const, entries: [{ workDate: monday, project: "NegBuy Portal", task: "Employee onboarding UI", hours: 7.5, overtimeHours: 0, description: "Built profile form" }] },
      { employee: "zainab", status: "SUBMITTED" as const, entries: [{ workDate: monday, project: "NegBuy Portal", task: "HRMS dashboard", hours: 8, overtimeHours: 1, description: "Dashboard cards" }, { workDate: dateShift(1), project: "NegBuy Portal", task: "HRMS dashboard", hours: 8, overtimeHours: 0, description: "Leave widgets" }] },
      { employee: "usman", status: "APPROVED" as const, entries: [{ workDate: monday, project: "Sales Ops", task: "Pipeline review", hours: 8, overtimeHours: 0, description: "Weekly review" }] },
    ];
    for (const sheet of timesheetSeeds) {
      await prisma.hrTimesheet.upsert({
        where: { employeeId_weekStart: { employeeId: employeeIds[sheet.employee], weekStart: monday } },
        create: {
          employeeId: employeeIds[sheet.employee],
          weekStart: monday,
          status: sheet.status,
          submittedAt: sheet.status === "DRAFT" ? null : now,
          approvedById: sheet.status === "APPROVED" ? userIds.omar : null,
          approvedAt: sheet.status === "APPROVED" ? now : null,
          entries: { create: sheet.entries },
        },
        update: {},
      });
    }

    if ((await prisma.hrChecklistItem.count({ where: { employeeId: employeeIds.hamza, kind: "ONBOARDING" } })) === 0) {
      await prisma.hrChecklistItem.createMany({
        data: [
          { employeeId: employeeIds.hamza, kind: "ONBOARDING", title: "Sign employment contract", sortOrder: 1, done: true, completedAt: dateOnly("2026-11-02") },
          { employeeId: employeeIds.hamza, kind: "ONBOARDING", title: "Submit ID and address proof", sortOrder: 2 },
          { employeeId: employeeIds.hamza, kind: "ONBOARDING", title: "Assign laptop and accounts", sortOrder: 3 },
          { employeeId: employeeIds.hamza, kind: "OFFBOARDING", title: "Return access badge", sortOrder: 1 },
        ],
      });
      await prisma.hrEmployeeDocument.upsert({
        where: { id: "hrms-demo-doc-hamza-id" },
        create: {
          id: "hrms-demo-doc-hamza-id",
          employeeId: employeeIds.hamza,
          name: "Passport / National ID",
          category: "ID_PROOF",
          fileName: "hamza-tariq-id.pdf",
          fileUrl: "https://example.com/demo/hamza-tariq-id.pdf",
          version: 1,
          status: "PENDING",
          uploadedById: userIds.hamza,
        },
        update: {},
      });
    }

    await prisma.hrEmployeeContract.upsert({
      where: { id: "hrms-demo-contract-hamza" },
      create: {
        id: "hrms-demo-contract-hamza",
        employeeId: employeeIds.hamza,
        title: "Probationary Employment Contract",
        type: "PROBATION",
        status: "ACTIVE",
        startDate: dateOnly("2026-11-02"),
        endDate: dateOnly("2027-05-02"),
        probationEndDate: dateShift(20),
        salary: 52000,
        currency: "GBP",
        createdById: crmAdminId,
        updatedById: crmAdminId,
      },
      update: {},
    });
    await prisma.hrEmployeeContract.upsert({
      where: { id: "hrms-demo-contract-zainab" },
      create: {
        id: "hrms-demo-contract-zainab",
        employeeId: employeeIds.zainab,
        title: "Permanent Employment Contract",
        type: "PERMANENT",
        status: "ACTIVE",
        startDate: dateOnly("2025-04-14"),
        salary: 68000,
        currency: "GBP",
        createdById: crmAdminId,
        updatedById: crmAdminId,
      },
      update: {},
    });

    await prisma.hrExportTemplate.upsert({
      where: { name: "Monthly Payroll (CSV)" },
      create: {
        name: "Monthly Payroll (CSV)",
        format: "CSV",
        columns: ["employeeCode", "fullName", "department", "designation", "status", "baseSalary", "currency", "leaveAvailable", "daysPresent", "daysAbsent", "daysOnLeave", "totalHours", "overtimeHours"],
        createdById: crmAdminId,
      },
      update: {},
    });
    await prisma.hrExportTemplate.upsert({
      where: { name: "Attendance Summary (XLSX)" },
      create: {
        name: "Attendance Summary (XLSX)",
        format: "XLSX",
        columns: ["employeeCode", "fullName", "department", "daysPresent", "daysAbsent", "daysOnLeave", "totalHours", "overtimeHours"],
        createdById: crmAdminId,
      },
      update: {},
    });

    /* --------------------------------- Summary --------------------------------- */
    const [
      users,
      teams,
      websites,
      categories,
      brands,
      products,
      blogs,
      pages,
      emails,
      tasks,
      templates,
    ] = await prisma.$transaction([
      prisma.user.count(),
      prisma.team.count(),
      prisma.website.count(),
      prisma.category.count(),
      prisma.brand.count(),
      prisma.product.count(),
      prisma.blog.count(),
      prisma.pageMeta.count(),
      prisma.email.count(),
      prisma.task.count(),
      prisma.emailTemplate.count(),
    ]);

    console.log("Demo data seeded:");
    console.log(
      JSON.stringify(
        {
          users,
          teams,
          websites,
          categories,
          brands,
          products,
          blogs,
          pages,
          emails,
          tasks,
          templates,
        },
        null,
        2,
      ),
    );
    console.log(`Demo CRM/CMS accounts use password: ${DEMO_PASSWORD}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

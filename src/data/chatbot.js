// Rules for the AI chat box (used when /api/chat is not switched on). No prices are quoted in chat; price questions
// point to the cost estimator and the free survey. Add { id, keywords: [...], reply } entries for more topics.
// Set PUBLIC_CHAT_ENDPOINT in .env to use a real AI backend instead.
import { SITE } from '../config/site.js';

export const chatbot = {
  title: 'PackersHub AI chat',
  greeting: 'Hello. Tell me what you want to move and where, and I will pass it to the team.',
  fallback: 'I have noted your message. Send it to the team on WhatsApp or call, and they will reply with the details.',
  handoffLabel: 'Send this on WhatsApp',
  chips: ['Get a quote', 'Track my move', 'Contact details', 'Which cities?'],
  intents: [
    {
      id: 'price',
      keywords: ['price', 'cost', 'charge', 'rate', 'how much', 'quote', 'estimate', 'rupee', 'ధర', 'ఎంత', 'कीमत', 'रेट', 'भाव', 'விலை', 'ಬೆಲೆ', 'വില'],
      reply: 'The cost estimator gives an instant price range and the truck size for your move. The written quote comes after a free survey, and GST is extra.',
      action: 'estimate',
    },
    {
      id: 'track',
      keywords: ['track', 'tracking', 'where is my', 'truck location', 'driver', 'status', 'ట్రాక్', 'ट्रैक'],
      reply: 'Open Track your move and enter the booking ID the team sent you, with the last 4 digits of your mobile. You will see each stage and, after loading, the truck position.',
      action: 'track',
    },
    {
      id: 'trust',
      keywords: ['gst', 'iba', 'verified', 'trust', 'fake', 'genuine', 'licence', 'license', 'review'],
      reply: 'The trust page lists our office address, GST and IBA details when published, how movers are verified, and real customer reviews only.',
      action: 'trust',
    },
    {
      id: 'contact',
      keywords: ['contact', 'phone', 'call', 'number', 'address', 'email', 'whatsapp', 'ఫోన్', 'నంబర్', 'फोन', 'नंबर'],
      reply: `Phone and WhatsApp: ${SITE.phoneDisplay}. Email: ${SITE.email}. Office: ${SITE.address.street}, ${SITE.address.locality}, ${SITE.address.region} ${SITE.address.postalCode}.`,
    },
    {
      id: 'cities',
      keywords: ['city', 'cities', 'location', 'area', 'serve', 'service area', 'available in', 'ఊరు', 'शहर'],
      reply: 'PackersHub has pages for 100 cities across Andhra Pradesh, Telangana, Tamil Nadu, Karnataka and Kerala. Open Locations in the menu to find yours.',
    },
    {
      id: 'greeting',
      keywords: ['hi', 'hello', 'hey', 'namaste', 'namaskaram', 'vanakkam', 'నమస్తే', 'నమస్కారం'],
      reply: 'Hello. What would you like to move, and from which city to which city?',
    },
  ],
};

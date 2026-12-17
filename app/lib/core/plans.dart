/// TriNetra plans — prices exactly as written in the Master Blueprint.
/// The backend (/api/plans) is the source of truth; this list is the
/// offline fallback shown before the API answers.
class Plan {
  final String id;
  final String name;
  final int priceInr;
  final String period; // free | one-time | day | month | year
  final int? credits;

  const Plan({
    required this.id,
    required this.name,
    required this.priceInr,
    required this.period,
    this.credits,
  });
}

const List<Plan> kPlans = [
  Plan(id: 'advanced-edit', name: 'Advanced Edit', priceInr: 199, period: 'one-time'),
  Plan(id: 'unlimited-media', name: 'Unlimited Upload/Download', priceInr: 399, period: 'one-time'),
  Plan(id: 'free-boost', name: 'Free Boost (70/30)', priceInr: 0, period: 'free'),
  Plan(id: 'paid-boost-day', name: 'Paid Boost (25/75)', priceInr: 349, period: 'day'),
  Plan(id: 'paid-boost-month', name: 'Paid Boost (25/75)', priceInr: 10000, period: 'month'),
  Plan(id: 'paid-boost-monetize-day', name: 'Paid Boost + Monetization (100%)', priceInr: 799, period: 'day'),
  Plan(id: 'paid-boost-monetize-month', name: 'Paid Boost + Monetization (100%)', priceInr: 20000, period: 'month'),
  Plan(id: 'pro-auto-boost', name: 'Pro Auto-Boost', priceInr: 28000, period: 'month'),
  Plan(id: 'ai-chatbot', name: 'AI Mode A: Chatbot', priceInr: 2499, period: 'month'),
  Plan(id: 'ai-agentic', name: 'AI Mode B: Agentic AI', priceInr: 2999, period: 'month', credits: 300),
  Plan(id: 'ai-agentic-own-key', name: 'AI Mode B (own API keys)', priceInr: 299, period: 'month'),
  Plan(id: 'ai-api-key-yearly', name: 'AI API-key connection', priceInr: 299, period: 'year'),
  Plan(id: 'ai-super-agentic', name: 'AI Mode C: Super Agentic AI', priceInr: 9999, period: 'month', credits: 900),
  Plan(id: 'ai-os-creation', name: 'OS Creation Tier', priceInr: 79999, period: 'month', credits: 5000),
  Plan(id: 'auto-escalation', name: 'Auto-Escalation', priceInr: 39999, period: 'month'),
];

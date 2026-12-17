/// Owner rule (Master Blueprint): the owner logs in with his Gmail and
/// everything is free for him; everyone else pays.
///
/// SECURITY: [emailVerified] must come from a verified identity provider
/// (Google sign-in via Appwrite). An email the user merely typed must
/// never unlock owner access. The server re-checks this rule on every
/// paid action; this client copy only decides what price to display.
class OwnerRule {
  static const String ownerEmail = 'suryabhai19966@gmail.com';

  static bool isOwner({required String? email, required bool emailVerified}) {
    if (!emailVerified || email == null) return false;
    return email.trim().toLowerCase() == ownerEmail;
  }

  /// Price shown to this user for a plan. Owner always sees 0.
  static int priceForUser({
    required int planPriceInr,
    required String? email,
    required bool emailVerified,
  }) {
    if (isOwner(email: email, emailVerified: emailVerified)) return 0;
    return planPriceInr;
  }
}

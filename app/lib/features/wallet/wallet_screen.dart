import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/plans.dart';

/// Phase 4 wallet + plans + checkout (4 gateways). Owner ke liye sab
/// free — backend payment skip karta hai. Setup baki ho to error sach.
class WalletScreen extends StatefulWidget {
  const WalletScreen({super.key, required this.api, required this.isOwner});
  final ApiClient api;
  final bool isOwner;

  @override
  State<WalletScreen> createState() => _WalletScreenState();
}

class _WalletScreenState extends State<WalletScreen> {
  String _gateway = 'payu';
  String _status = '';
  Map<String, dynamic>? _wallet;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final wallet = await widget.api.wallet();
      if (mounted) setState(() => _wallet = wallet);
    } catch (e) {
      if (mounted) setState(() => _status = 'वॉलेट नहीं आया: $e');
    }
  }

  Future<void> _checkout(String planId) async {
    try {
      final data = await widget.api.checkout(planId: planId, gateway: _gateway);
      if (!mounted) return;
      setState(() => _status = data['status'] == 'owner-free' || data['status'] == 'free-plan'
          ? 'यह योजना तुम्हारे लिए मुफ़्त है। कोई भुगतान नहीं लगेगा।'
          : 'चेकआउट तैयार है। अभी कोई पैसा नहीं कटा है — भुगतान माध्यम के पन्ने पर होगा।');
      _load();
    } catch (e) {
      if (mounted) setState(() => _status = 'भुगतान शुरू नहीं हुआ: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final wallet = _wallet;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          wallet == null
              ? 'वॉलेट लोड हो रहा है…'
              : 'बैलेंस: ₹${wallet['balanceInr']} · उपलब्ध: ₹${wallet['availableInr']}',
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 12),
        DropdownButton<String>(
          value: _gateway,
          items: const [
            DropdownMenuItem(value: 'payu', child: Text('PayU India')),
            DropdownMenuItem(value: 'braintree-paypal', child: Text('Braintree + PayPal')),
            DropdownMenuItem(value: 'paddle', child: Text('Paddle')),
            DropdownMenuItem(value: 'adyen', child: Text('Adyen')),
          ],
          onChanged: (v) => setState(() => _gateway = v ?? 'payu'),
        ),
        for (final plan in kPlans)
          ListTile(
            title: Text(plan.name),
            subtitle: Text(plan.period),
            trailing: Text(
              widget.isOwner || plan.priceInr == 0 ? '₹0' : '₹${plan.priceInr}',
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
            onTap: () => _checkout(plan.id),
          ),
        if (_status.isNotEmpty) Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Text(_status),
        ),
      ],
    );
  }
}

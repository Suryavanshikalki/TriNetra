import 'package:flutter/material.dart';

import '../../core/api_client.dart';

/// Phase 3 marketplace: asal products backend -> Appwrite se.
/// Saman lagana bhi wahi API se hota hai, nakli listing nahi.
class MarketplaceScreen extends StatefulWidget {
  const MarketplaceScreen({super.key, required this.api});
  final ApiClient api;

  @override
  State<MarketplaceScreen> createState() => _MarketplaceScreenState();
}

class _MarketplaceScreenState extends State<MarketplaceScreen> {
  late Future<List<dynamic>> _future;
  final _title = TextEditingController();
  final _price = TextEditingController();

  @override
  void initState() {
    super.initState();
    _future = widget.api.products();
  }

  void _reload() => setState(() => _future = widget.api.products());

  @override
  void dispose() {
    _title.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    try {
      await widget.api.createProduct({
        'title': _title.text.trim(),
        'priceInr': num.tryParse(_price.text.trim()) ?? 0,
      });
      _title.clear();
      _price.clear();
      _reload();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('सामान नहीं लगा: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _title,
                    decoration: const InputDecoration(labelText: 'सामान का नाम'),
                  ),
                ),
                const SizedBox(width: 8),
                SizedBox(
                  width: 110,
                  child: TextField(
                    controller: _price,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'मूल्य ₹'),
                  ),
                ),
                IconButton(onPressed: _add, icon: const Icon(Icons.add_circle)),
              ],
            ),
          ),
          Expanded(
            child: FutureBuilder<List<dynamic>>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (snapshot.hasError) {
                  return Center(child: Text('मार्केटप्लेस नहीं आया: ${snapshot.error}'));
                }
                final items = snapshot.data ?? const [];
                if (items.isEmpty) {
                  return const Center(child: Text('अभी कोई सामान नहीं लगा है।'));
                }
                return ListView.builder(
                  itemCount: items.length,
                  itemBuilder: (context, i) {
                    final p = items[i] as Map<String, dynamic>;
                    return ListTile(
                      title: Text('${p['title'] ?? ''}'),
                      subtitle: Text(
                        '${p['description'] ?? ''}\n'
                        '${p['size'] ?? ''} · ${p['color'] ?? ''} · ${p['material'] ?? ''}\n'
                        'बेचने वाला: ${p['sellerName'] ?? ''}',
                      ),
                      trailing: Text('₹${p['priceInr'] ?? 0}'),
                    );
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

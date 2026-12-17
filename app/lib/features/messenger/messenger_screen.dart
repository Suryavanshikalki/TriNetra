import 'package:flutter/material.dart';

import '../../core/api_client.dart';

/// Phase 4 messenger: Kalki broadcast (public), owner private message,
/// conversations list, chat settings. Mutual rule backend par lagta hai;
/// error sach dikhta hai, nakli chat nahi.
class MessengerScreen extends StatefulWidget {
  const MessengerScreen({super.key, required this.api});
  final ApiClient api;

  @override
  State<MessengerScreen> createState() => _MessengerScreenState();
}

class _MessengerScreenState extends State<MessengerScreen> {
  final _ownerText = TextEditingController();
  String _status = '';
  List<dynamic> _broadcast = [];
  List<dynamic> _conversations = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final broadcast = await widget.api.ownerBroadcast();
      final conversations = await widget.api.conversations();
      if (!mounted) return;
      setState(() {
        _broadcast = broadcast;
        _conversations = conversations;
      });
    } catch (e) {
      if (mounted) setState(() => _status = 'लोड नहीं हुआ: $e');
    }
  }

  Future<void> _sendToOwner() async {
    try {
      await widget.api.sendOwnerMessage(_ownerText.text);
      _ownerText.clear();
      if (mounted) {
        setState(() => _status = 'संदेश मालिक को भेज दिया गया। यह सिर्फ़ तुम और मालिक देखोगे।');
      }
    } catch (e) {
      if (mounted) setState(() => _status = 'संदेश नहीं गया: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Kalki प्रसारण', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
        if (_broadcast.isEmpty) const Text('अभी कोई प्रसारण नहीं है।'),
        for (final m in _broadcast)
          ListTile(title: const Text('kalki'), subtitle: Text('${(m as Map)['text'] ?? ''}')),
        const Divider(),
        TextField(
          controller: _ownerText,
          decoration: const InputDecoration(labelText: 'Kalki को निजी संदेश'),
        ),
        const SizedBox(height: 8),
        FilledButton(onPressed: _sendToOwner, child: const Text('मालिक को भेजो')),
        const Divider(),
        const Text('मेरी बातचीत', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
        if (_conversations.isEmpty)
          const Text('अभी कोई बातचीत नहीं है। म्यूचुअल फॉलो के बाद बातचीत बनेगी।'),
        for (final c in _conversations)
          ListTile(
            title: Text('${(c as Map)['name'] ?? c['type'] ?? ''}'),
            subtitle: Text('${c['type'] ?? ''}'),
          ),
        if (_status.isNotEmpty) Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Text(_status),
        ),
      ],
    );
  }
}

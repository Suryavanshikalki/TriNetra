import 'package:flutter/material.dart';

import '../../core/api_client.dart';

/// Phase 4 AI chat: chatbot/agentic/super/os modes, credits backend par.
/// Provider setup na ho to error sach dikhega, nakli jawab nahi.
class AiChatScreen extends StatefulWidget {
  const AiChatScreen({super.key, required this.api});
  final ApiClient api;

  @override
  State<AiChatScreen> createState() => _AiChatScreenState();
}

class _AiChatScreenState extends State<AiChatScreen> {
  final _message = TextEditingController();
  String _mode = 'chatbot';
  String _answer = '';
  bool _busy = false;

  Future<void> _ask() async {
    setState(() { _busy = true; _answer = 'AI सोच रहा है…'; });
    try {
      final data = await widget.api.aiChat(mode: _mode, message: _message.text);
      if (mounted) setState(() => _answer = '${data['text'] ?? ''}');
    } catch (e) {
      if (mounted) setState(() => _answer = 'AI जवाब नहीं आया: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          DropdownButton<String>(
            value: _mode,
            items: const [
              DropdownMenuItem(value: 'chatbot', child: Text('Chatbot (रोज़ 8 मुफ़्त)')),
              DropdownMenuItem(value: 'agentic', child: Text('Agentic AI (20 क्रेडिट मुफ़्त एक बार)')),
              DropdownMenuItem(value: 'super', child: Text('Super Agentic AI')),
              DropdownMenuItem(value: 'os', child: Text('OS Creation')),
            ],
            onChanged: (v) => setState(() => _mode = v ?? 'chatbot'),
          ),
          TextField(
            controller: _message,
            decoration: const InputDecoration(labelText: 'सवाल'),
            maxLines: 3,
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _busy ? null : _ask,
            child: const Text('AI से पूछो'),
          ),
          const SizedBox(height: 16),
          Expanded(child: SingleChildScrollView(child: Text(_answer))),
        ],
      ),
    );
  }
}

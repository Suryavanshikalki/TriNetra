import 'package:flutter/material.dart';

import '../../core/api_client.dart';

/// Phase 3 create post / reel. Backend upload-limit niyam lagata hai
/// (bina recharge photo/PDF 3 MB, video 50 MB; malik ke liye muft).
class CreatePostScreen extends StatefulWidget {
  const CreatePostScreen({super.key, required this.api});
  final ApiClient api;

  @override
  State<CreatePostScreen> createState() => _CreatePostScreenState();
}

class _CreatePostScreenState extends State<CreatePostScreen> {
  final _text = TextEditingController();
  final _media = TextEditingController();
  final _location = TextEditingController();
  String _kind = 'post';
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    _media.dispose();
    _location.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.api.createPost(
        text: _text.text.trim(),
        mediaUrl: _media.text.trim(),
        mediaType: _kind == 'reel' ? 'video' : 'text',
        kind: _kind,
        location: _location.text.trim(),
      );
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      setState(() => _error = 'पोस्ट नहीं हुई: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('नई पोस्ट')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            TextField(
              controller: _text,
              decoration: const InputDecoration(labelText: 'क्या सोच रहे हो?'),
              maxLines: 4,
            ),
            TextField(
              controller: _media,
              decoration: const InputDecoration(
                labelText: 'मीडिया URL (https, वैकल्पिक)',
              ),
            ),
            TextField(
              controller: _location,
              decoration: const InputDecoration(labelText: 'लोकेशन'),
            ),
            DropdownButton<String>(
              value: _kind,
              items: const [
                DropdownMenuItem(value: 'post', child: Text('पोस्ट')),
                DropdownMenuItem(value: 'reel', child: Text('रील')),
              ],
              onChanged: (v) => setState(() => _kind = v ?? 'post'),
            ),
            if (_error != null) Text(_error!, style: const TextStyle(color: Colors.red)),
            ElevatedButton(
              onPressed: _busy ? null : _submit,
              child: Text(_busy ? 'पोस्ट हो रही है…' : 'पोस्ट करो'),
            ),
          ],
        ),
      ),
    );
  }
}

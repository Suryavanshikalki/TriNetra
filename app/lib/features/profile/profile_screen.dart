import 'package:flutter/material.dart';

import '../../core/api_client.dart';

/// Profile screen (Phase 2): bio, photo/cover URL, status, app lock.
/// Loads and saves through the backend (Appwrite database document).
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key, required this.api, required this.auth});

  final ApiClient api;
  final AuthResult auth;

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _bio = TextEditingController();
  final _photoUrl = TextEditingController();
  final _coverUrl = TextEditingController();
  final _status = TextEditingController();
  bool _appLock = false;
  bool _busy = true;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _bio.dispose();
    _photoUrl.dispose();
    _coverUrl.dispose();
    _status.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final profile = await widget.api.getProfile();
      if (!mounted) return;
      setState(() {
        _bio.text = profile.bio;
        _photoUrl.text = profile.photoUrl;
        _coverUrl.text = profile.coverUrl;
        _status.text = profile.status;
        _appLock = profile.appLock;
        _busy = false;
      });
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _message = 'प्रोफ़ाइल नहीं आई: ${e.message}';
        });
      }
    }
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await widget.api.saveProfile(Profile(
        bio: _bio.text.trim(),
        photoUrl: _photoUrl.text.trim(),
        coverUrl: _coverUrl.text.trim(),
        status: _status.text.trim(),
        appLock: _appLock,
      ));
      if (mounted) setState(() => _message = 'प्रोफ़ाइल सहेज दी गई।');
    } on ApiException catch (e) {
      if (mounted) setState(() => _message = 'नहीं सहेजा गया: ${e.message}');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_busy && _message == null) {
      return const Center(child: CircularProgressIndicator());
    }
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        Text(
          widget.auth.isOwner
              ? '${widget.auth.email} — मालिक, सब मुफ़्त'
              : widget.auth.email,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 16),
        TextField(controller: _bio, decoration: const InputDecoration(labelText: 'Bio')),
        TextField(
          controller: _photoUrl,
          decoration: const InputDecoration(labelText: 'प्रोफ़ाइल फोटो URL (https)'),
        ),
        TextField(
          controller: _coverUrl,
          decoration: const InputDecoration(labelText: 'कवर फोटो URL (https)'),
        ),
        TextField(controller: _status, decoration: const InputDecoration(labelText: 'स्टेटस')),
        SwitchListTile(
          title: const Text('ऐप लॉक'),
          value: _appLock,
          onChanged: (v) => setState(() => _appLock = v),
        ),
        if (_message != null) Text(_message!),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: _busy ? null : _save,
          child: const Text('प्रोफ़ाइल सहेजो'),
        ),
      ],
    );
  }
}

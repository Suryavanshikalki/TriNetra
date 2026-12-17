import 'package:flutter/material.dart';

import '../../core/api_client.dart';

/// Login / register screen (Phase 2). Calls the real backend, which
/// verifies against Appwrite. Errors are shown honestly — if Appwrite
/// setup is missing, the server says so and so does this screen.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.api, required this.onLoggedIn});

  final ApiClient api;
  final void Function(AuthResult result) onLoggedIn;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit(bool register) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = register
          ? await widget.api.register(
              name: _name.text.trim(),
              email: _email.text.trim(),
              password: _password.text,
            )
          : await widget.api.login(
              email: _email.text.trim(),
              password: _password.text,
            );
      if (mounted) widget.onLoggedIn(result);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'सर्वर से संपर्क नहीं हुआ — backend चालू है या नहीं, जाँचो।');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('TriNetra — लॉगिन')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'मालिक अपने Gmail से लॉगिन करेगा तो सब कुछ मुफ़्त चलेगा।',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'नाम (सिर्फ़ नया खाता)'),
            ),
            TextField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(labelText: 'Gmail / ईमेल'),
            ),
            TextField(
              controller: _password,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'पासवर्ड (कम से कम 8 अक्षर)'),
            ),
            const SizedBox(height: 16),
            if (_error != null)
              Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: _busy ? null : () => _submit(false),
              child: const Text('लॉगिन करो'),
            ),
            OutlinedButton(
              onPressed: _busy ? null : () => _submit(true),
              child: const Text('नया खाता बनाओ'),
            ),
          ],
        ),
      ),
    );
  }
}

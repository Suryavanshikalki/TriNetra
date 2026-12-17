import 'package:flutter/material.dart';

import '../../core/api_client.dart';

/// Blueprint Settings & Privacy. Items with a real backend
/// (language, dark mode, notifications, audience, active status,
/// media quality) load/save via /api/settings. Everything else is
/// listed honestly as "setup baki" — no fake toggle success.
class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key, required this.api});
  final ApiClient api;

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  Map<String, dynamic>? _settings;
  String _status = 'सेटिंग लोड हो रही है…';

  static const _setupBaki = <(String, String)>[
    ('Your Account', 'Password, security, personal details, connected experiences, ad preferences, verification — setup baki'),
    ('Tools and resources', 'Privacy Checkup, Family Centre, Default audience — setup baki (audience neeche real hai)'),
    ('Preferences', 'Content/Reaction preferences, Accessibility, Tab bar, Time management, Browser — setup baki'),
    ('Audience and visibility', 'Professional mode, Posts/Stories/Pages/Reels visibility — setup baki'),
    ('Permissions / Safety', 'Camera roll suggestions, Avatars, Tagging, Blocking — setup baki'),
    ('Payments & Activity', 'Ads payments, Payouts, Activity log, Device permissions, WhatsApp — Wallet tab real hai, baki setup baki'),
    ('Legal policies', 'Terms, Privacy Policy, Cookies, Community Standards — setup baki'),
  ];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final s = await widget.api.getSettings();
      setState(() {
        _settings = s;
        _status = s['persisted'] == true ? 'सहेजी हुई सेटिंग' : 'डिफ़ॉल्ट सेटिंग (अभी सहेजी नहीं गई)';
      });
    } catch (e) {
      setState(() => _status = 'सेटिंग नहीं आई: $e');
    }
  }

  Future<void> _save(Map<String, dynamic> patch) async {
    try {
      final s = await widget.api.saveSettings(patch);
      setState(() {
        _settings = s;
        _status = 'सेटिंग सहेज दी गई।';
      });
    } catch (e) {
      setState(() => _status = 'सेटिंग नहीं सहेजी गई: $e');
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = _settings;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Settings & Privacy', style: Theme.of(context).textTheme.headlineSmall),
        Text(_status),
        const SizedBox(height: 12),
        if (s != null) ...[
          ListTile(
            title: const Text('Language / भाषा'),
            subtitle: Text('${s['language']}'),
            trailing: DropdownButton<String>(
              value: const ['hi','en','bn','ta','te'].contains(s['language']) ? s['language'] as String : 'hi',
              items: const [
                DropdownMenuItem(value: 'hi', child: Text('हिंदी')),
                DropdownMenuItem(value: 'en', child: Text('English')),
                DropdownMenuItem(value: 'bn', child: Text('বাংলা')),
                DropdownMenuItem(value: 'ta', child: Text('தமிழ்')),
                DropdownMenuItem(value: 'te', child: Text('తెలుగు')),
              ],
              onChanged: (v) => v == null ? null : _save({'language': v}),
            ),
          ),
          SwitchListTile(
            title: const Text('Dark mode'),
            value: s['darkMode'] == true,
            onChanged: (v) => _save({'darkMode': v}),
          ),
          SwitchListTile(
            title: const Text('Notifications'),
            value: s['notifications'] == true,
            onChanged: (v) => _save({'notifications': v}),
          ),
          SwitchListTile(
            title: const Text('Active Status'),
            value: s['activeStatus'] == true,
            onChanged: (v) => _save({'activeStatus': v}),
          ),
          ListTile(
            title: const Text('Default audience'),
            subtitle: Text('${s['audience']}'),
            trailing: DropdownButton<String>(
              value: s['audience'] as String,
              items: const [
                DropdownMenuItem(value: 'public', child: Text('Public')),
                DropdownMenuItem(value: 'friends', child: Text('Friends')),
                DropdownMenuItem(value: 'private', child: Text('Private')),
              ],
              onChanged: (v) => v == null ? null : _save({'audience': v}),
            ),
          ),
          ListTile(
            title: const Text('Media quality'),
            subtitle: Text('${s['mediaQuality']}'),
            trailing: DropdownButton<String>(
              value: s['mediaQuality'] as String,
              items: const [
                DropdownMenuItem(value: 'auto', child: Text('Auto')),
                DropdownMenuItem(value: 'high', child: Text('High')),
                DropdownMenuItem(value: 'medium', child: Text('Medium')),
                DropdownMenuItem(value: 'low', child: Text('Low')),
              ],
              onChanged: (v) => v == null ? null : _save({'mediaQuality': v}),
            ),
          ),
        ],
        const Divider(),
        for (final item in _setupBaki)
          ListTile(title: Text(item.$1), subtitle: Text(item.$2)),
      ],
    );
  }
}

import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../settings/settings_screen.dart';

/// Blueprint Menu / Shortcuts. Entries that map to a real tab switch
/// to it; entries without a backend say "setup baki" honestly.
class MenuScreen extends StatelessWidget {
  const MenuScreen({super.key, required this.api, required this.onOpenTab});

  final ApiClient api;
  final void Function(int tabIndex) onOpenTab;

  @override
  Widget build(BuildContext context) {
    // Tab indexes must match HomeShell in app.dart.
    final real = <(IconData, String, int)>[
      (Icons.people_outline, 'Friends', 2),
      (Icons.dashboard_outlined, 'Dashboard', 3),
      (Icons.groups_outlined, 'Groups', 0),
      (Icons.play_circle_outline, 'Reels', 1),
      (Icons.storefront_outlined, 'Marketplace', 8),
      (Icons.dynamic_feed_outlined, 'Feeds', 0),
      (Icons.chat_bubble_outline, 'Messenger', 4),
      (Icons.smart_toy_outlined, 'AI', 5),
      (Icons.account_balance_wallet_outlined, 'Wallet & Payouts', 6),
      (Icons.person_outline, 'Profile', 9),
    ];
    const setupBaki = <String>[
      'Memories — setup baki',
      'Saved — setup baki',
      'Help and support — setup baki (Kalki ko Messenger se likho)',
      'Professional access — setup baki',
    ];
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Menu', style: Theme.of(context).textTheme.headlineSmall),
        for (final item in real)
          ListTile(
            leading: Icon(item.$1),
            title: Text(item.$2),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => onOpenTab(item.$3),
          ),
        ListTile(
          leading: const Icon(Icons.settings_outlined),
          title: const Text('Settings and privacy'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => Scaffold(
              appBar: AppBar(title: const Text('Settings and privacy')),
              body: SettingsScreen(api: api),
            )),
          ),
        ),
        const Divider(),
        for (final label in setupBaki) ListTile(title: Text(label)),
      ],
    );
  }
}

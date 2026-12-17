import 'package:flutter/material.dart';

import 'core/api_client.dart';
import 'features/auth/login_screen.dart';
import 'features/profile/profile_screen.dart';
import 'features/feed/feed_screen.dart';
import 'features/marketplace/marketplace_screen.dart';
import 'features/reels/reels_screen.dart';
import 'features/messenger/messenger_screen.dart';
import 'features/wallet/wallet_screen.dart';
import 'features/ai/ai_chat_screen.dart';
import 'features/menu/menu_screen.dart';

/// Phase 5 app shell: strict entry (no login = no app, no Skip button).
/// Blueprint bottom navigation: Home, Reels, Friends, Dashboard,
/// Notifications, Profile — plus Messenger, AI, Wallet, Marketplace,
/// Menu. Tabs without a backend say "setup baki" honestly.
class TriNetraApp extends StatefulWidget {
  const TriNetraApp({super.key});

  @override
  State<TriNetraApp> createState() => _TriNetraAppState();
}

class _TriNetraAppState extends State<TriNetraApp> {
  final ApiClient _api = ApiClient();
  AuthResult? _auth;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TriNetra',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF6D28D9)),
        useMaterial3: true,
      ),
      home: _auth == null
          ? LoginScreen(
              api: _api,
              onLoggedIn: (result) => setState(() => _auth = result),
            )
          : HomeShell(api: _api, auth: _auth!),
    );
  }
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key, required this.api, required this.auth});

  final ApiClient api;
  final AuthResult auth;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  // Index order is also used by MenuScreen.onOpenTab — keep in sync.
  static const _tabs = <(IconData, String)>[
    (Icons.home, 'Home'),
    (Icons.play_circle_outline, 'Reels'),
    (Icons.people_outline, 'Friends'),
    (Icons.dashboard_outlined, 'Dashboard'),
    (Icons.chat_bubble_outline, 'Messenger'),
    (Icons.smart_toy_outlined, 'AI'),
    (Icons.account_balance_wallet_outlined, 'Wallet'),
    (Icons.notifications_outlined, 'Notifications'),
    (Icons.storefront_outlined, 'Marketplace'),
    (Icons.person_outline, 'Profile'),
    (Icons.menu, 'Menu'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('TriNetra')),
      body: switch (_index) {
        0 => FeedScreen(api: widget.api),
        1 => ReelsScreen(api: widget.api),
        2 => const _SetupBaki(
            title: 'Friends',
            detail: 'म्यूचुअल कनेक्शन का नियम backend में है, लेकिन फ्रेंड सूची का setup baki है। अभी Messenger से Kalki को लिख सकते हो।'),
        3 => _Dashboard(onOpenTab: (i) => setState(() => _index = i), isOwner: widget.auth.isOwner),
        4 => MessengerScreen(api: widget.api),
        5 => AiChatScreen(api: widget.api),
        6 => WalletScreen(api: widget.api, isOwner: widget.auth.isOwner),
        7 => const _SetupBaki(
            title: 'Notifications',
            detail: 'नोटिफ़िकेशन का setup baki है। यहाँ कोई नकली नोटिफ़िकेशन नहीं दिखाया जा रहा है।'),
        8 => MarketplaceScreen(api: widget.api),
        9 => ProfileScreen(api: widget.api, auth: widget.auth),
        10 => MenuScreen(api: widget.api, onOpenTab: (i) => setState(() => _index = i)),
        _ => _ComingInPhase(tab: _tabs[_index].$2),
      },
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: [
          for (final tab in _tabs)
            NavigationDestination(icon: Icon(tab.$1), label: tab.$2),
        ],
      ),
    );
  }
}

class _SetupBaki extends StatelessWidget {
  const _SetupBaki({required this.title, required this.detail});
  final String title;
  final String detail;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Text('$title\n$detail', textAlign: TextAlign.center),
      ),
    );
  }
}

class _Dashboard extends StatelessWidget {
  const _Dashboard({required this.onOpenTab, required this.isOwner});
  final void Function(int tabIndex) onOpenTab;
  final bool isOwner;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Dashboard', style: Theme.of(context).textTheme.headlineSmall),
        Text(isOwner
            ? 'मालिक खाता: हर योजना तुम्हारे लिए मुफ़्त है।'
            : 'योजनाओं के मूल्य Wallet में दिखेंगे।'),
        ListTile(
          leading: const Icon(Icons.account_balance_wallet_outlined),
          title: const Text('Wallet और योजनाएँ'),
          onTap: () => onOpenTab(6),
        ),
        ListTile(
          leading: const Icon(Icons.storefront_outlined),
          title: const Text('Marketplace'),
          onTap: () => onOpenTab(8),
        ),
        const ListTile(
          title: Text('Creator analytics — setup baki'),
          subtitle: Text('अभी कोई नकली आँकड़े नहीं दिखाए जा रहे हैं।'),
        ),
      ],
    );
  }
}

class _ComingInPhase extends StatelessWidget {
  final String tab;
  const _ComingInPhase({required this.tab});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Text(
          '$tab\nयह हिस्सा अगले चरण में असली बनेगा।\nअभी यहाँ कोई नकली स्क्रीन नहीं दिखाई जा रही है।',
          textAlign: TextAlign.center,
        ),
      ),
    );
  }
}


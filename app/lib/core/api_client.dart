import 'dart:convert';

import 'package:http/http.dart' as http;

/// Backend API client (Phase 2). Talks to the TriNetra backend, which
/// talks to Appwrite server-side. No secret key ever lives in the app.
///
/// [baseUrl] is injected at build/run time, e.g.
///   flutter run --dart-define=API_BASE=https://api.example.com
/// Only non-secret values may be passed via --dart-define.
class ApiClient {
  ApiClient({http.Client? client}) : _client = client ?? http.Client();

  static const String baseUrl = String.fromEnvironment(
    'API_BASE',
    defaultValue: 'http://localhost:8080',
  );

  final http.Client _client;
  String? _sessionSecret;

  bool get isLoggedIn => _sessionSecret != null;

  Map<String, String> get _headers => {
        'content-type': 'application/json',
        if (_sessionSecret != null) 'authorization': 'Bearer $_sessionSecret',
      };

  Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
  }) async {
    final uri = Uri.parse('$baseUrl$path');
    final http.Response res;
    switch (method) {
      case 'POST':
        res = await _client.post(uri, headers: _headers, body: jsonEncode(body ?? {}));
      case 'PUT':
        res = await _client.put(uri, headers: _headers, body: jsonEncode(body ?? {}));
      default:
        res = await _client.get(uri, headers: _headers);
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode < 200 || res.statusCode >= 300) {
      final missing = (data['missing'] as List?)?.join(', ');
      throw ApiException(
        (data['message'] ?? data['error'] ?? 'HTTP ${res.statusCode}').toString() +
            (missing == null ? '' : ' (बाकी: $missing)'),
      );
    }
    return data;
  }

  Future<AuthResult> register({
    required String name,
    required String email,
    required String password,
  }) async {
    final data = await _request('POST', '/api/auth/register', body: {
      'name': name,
      'email': email,
      'password': password,
    });
    _sessionSecret = data['sessionSecret'] as String?;
    return AuthResult.fromJson(data);
  }

  Future<AuthResult> login({required String email, required String password}) async {
    final data = await _request('POST', '/api/auth/login', body: {
      'email': email,
      'password': password,
    });
    _sessionSecret = data['sessionSecret'] as String?;
    return AuthResult.fromJson(data);
  }

  Future<AuthResult> me() async => AuthResult.fromJson(await _request('GET', '/api/auth/me'));

  Future<void> logout() async {
    try {
      await _request('POST', '/api/auth/logout', body: {});
    } finally {
      _sessionSecret = null;
    }
  }

  Future<Profile> getProfile() async {
    final data = await _request('GET', '/api/profile');
    return Profile.fromJson(data['profile'] as Map<String, dynamic>);
  }

  Future<Profile> saveProfile(Profile profile) async {
    final data = await _request('PUT', '/api/profile', body: profile.toJson());
    return Profile.fromJson(data['profile'] as Map<String, dynamic>);
  }

  // ---- Phase 3: social (backend -> Appwrite) ----
  Future<List<dynamic>> feed() async =>
      (await _request('GET', '/api/feed'))['posts'] as List<dynamic>;

  Future<List<dynamic>> reels() async =>
      (await _request('GET', '/api/reels'))['posts'] as List<dynamic>;

  Future<List<dynamic>> stories() async =>
      (await _request('GET', '/api/stories'))['stories'] as List<dynamic>;

  Future<Map<String, dynamic>> createPost({
    required String text,
    String mediaUrl = '',
    String mediaType = 'text',
    String kind = 'post',
    String location = '',
  }) =>
      _request('POST', '/api/posts', body: {
        'text': text,
        'mediaUrl': mediaUrl,
        'mediaType': mediaType,
        'kind': kind,
        'location': location,
      });

  Future<Map<String, dynamic>> react(String postId, String type) =>
      _request('POST', '/api/posts/$postId/reactions', body: {'type': type});

  Future<List<dynamic>> products() async =>
      (await _request('GET', '/api/marketplace/products'))['products']
          as List<dynamic>;

  Future<Map<String, dynamic>> createProduct(Map<String, dynamic> data) =>
      _request('POST', '/api/marketplace/products', body: data);

  Future<List<dynamic>> complaints() async =>
      (await _request('GET', '/api/complaints'))['complaints'] as List<dynamic>;

  // ---- Phase 4: messenger / wallet / payments / AI ----
  Future<List<dynamic>> ownerBroadcast() async =>
      (await _request('GET', '/api/messenger/owner/broadcast'))['messages']
          as List<dynamic>;

  Future<Map<String, dynamic>> sendOwnerMessage(String text) =>
      _request('POST', '/api/messenger/owner/message', body: {'text': text});

  Future<List<dynamic>> conversations() async =>
      (await _request('GET', '/api/messenger/conversations'))['conversations']
          as List<dynamic>;

  Future<Map<String, dynamic>> wallet() => _request('GET', '/api/wallet');

  Future<Map<String, dynamic>> checkout({
    required String planId,
    required String gateway,
  }) =>
      _request('POST', '/api/payments/checkout',
          body: {'planId': planId, 'gateway': gateway});

  Future<Map<String, dynamic>> aiChat({
    required String mode,
    required String message,
  }) =>
      _request('POST', '/api/ai/chat', body: {'mode': mode, 'message': message});

  // ---- Phase 5: settings ----
  Future<Map<String, dynamic>> getSettings() async =>
      (await _request('GET', '/api/settings'))['settings'] as Map<String, dynamic>;

  Future<Map<String, dynamic>> saveSettings(Map<String, dynamic> patch) async =>
      (await _request('PUT', '/api/settings', body: patch))['settings']
          as Map<String, dynamic>;

  Future<Map<String, dynamic>> translate({
    required String text,
    required String targetLanguage,
  }) =>
      _request('POST', '/api/translate',
          body: {'text': text, 'targetLanguage': targetLanguage});
}


class ApiException implements Exception {
  ApiException(this.message);
  final String message;
  @override
  String toString() => message;
}

class AuthResult {
  const AuthResult({required this.email, required this.name, required this.isOwner});

  factory AuthResult.fromJson(Map<String, dynamic> json) {
    final user = (json['user'] as Map<String, dynamic>?) ?? const {};
    return AuthResult(
      email: (user['email'] ?? '') as String,
      name: (user['name'] ?? '') as String,
      isOwner: json['isOwner'] == true,
    );
  }

  final String email;
  final String name;
  final bool isOwner;
}

class Profile {
  const Profile({
    this.bio = '',
    this.photoUrl = '',
    this.coverUrl = '',
    this.status = '',
    this.appLock = false,
  });

  factory Profile.fromJson(Map<String, dynamic> json) => Profile(
        bio: (json['bio'] ?? '') as String,
        photoUrl: (json['photoUrl'] ?? '') as String,
        coverUrl: (json['coverUrl'] ?? '') as String,
        status: (json['status'] ?? '') as String,
        appLock: json['appLock'] == true,
      );

  final String bio;
  final String photoUrl;
  final String coverUrl;
  final String status;
  final bool appLock;

  Map<String, dynamic> toJson() => {
        'bio': bio,
        'photoUrl': photoUrl,
        'coverUrl': coverUrl,
        'status': status,
        'appLock': appLock,
      };
}

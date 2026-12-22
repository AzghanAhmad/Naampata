import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/presentation/auth_controller.dart';
import '../data/business_repository.dart';
import '../domain/business_models.dart';

final businessProvider = FutureProvider.autoDispose.family<BusinessDetail, String>(
  (ref, slug) => ref.watch(businessRepositoryProvider).bySlug(slug),
);

/// Saved / following state of the signed-in user (guests: nothing saved,
/// no call). Other features invalidate this after changing saves.
final businessEngagementProvider = FutureProvider.autoDispose.family<EngagementState, String>((
  ref,
  businessId,
) {
  if (ref.watch(currentUserProvider) == null) {
    return const EngagementState();
  }
  return ref.watch(businessRepositoryProvider).engagement(businessId);
});

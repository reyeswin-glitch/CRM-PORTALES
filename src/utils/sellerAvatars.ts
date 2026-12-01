import avatarJorge from '../assets/images/avatar_jorge_rubio_1791139082268.jpg';
import avatarJuan from '../assets/images/avatar_juan_carranza_1791139093585.jpg';
import avatarRodolfo from '../assets/images/avatar_rodolfo_quillupangui_1791139104330.jpg';

const DEFAULT_AVATARS_BY_ID: Record<string, string> = {
  jorge: avatarJorge,
  juan: avatarJuan,
  rodolfo: avatarRodolfo,
};

export function resolveSellerAvatar(seller: { id?: string; name?: string; avatar?: string }): string {
  const raw = (seller.avatar || '').trim();
  const isBrokenLegacyPath =
    !raw ||
    raw.startsWith('/src/assets/') ||
    raw.startsWith('src/assets/');

  if (!isBrokenLegacyPath) {
    return raw;
  }

  const lowerId = (seller.id || '').toLowerCase();
  if (DEFAULT_AVATARS_BY_ID[lowerId]) {
    return DEFAULT_AVATARS_BY_ID[lowerId];
  }

  const search = `${raw} ${seller.name || ''} ${seller.id || ''}`.toLowerCase();
  if (search.includes('jorge')) return avatarJorge;
  if (search.includes('juan')) return avatarJuan;
  if (search.includes('rodolfo')) return avatarRodolfo;

  return raw;
}

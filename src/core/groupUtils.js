import { normalizePhone } from '../../config.js';
import { jidToNumber, sameUser } from './utils.js';

/** Semua identitas yang mungkin dimiliki satu peserta grup (PN / LID). */
const identitiesOf = (participant) =>
  [participant?.id, participant?.lid, participant?.phoneNumber].filter(Boolean);

/** Cocokkan peserta grup dengan sebuah JID, baik PN maupun LID. */
export function findGroupParticipant(metadata, jid) {
  if (!jid || !metadata?.participants?.length) return null;
  return (
    metadata.participants.find((participant) =>
      identitiesOf(participant).some((identity) => sameUser(identity, jid))
    ) || null
  );
}

/** Apakah peserta grup sama dengan salah satu JID yang diberikan. */
export function matchesAnyJid(participant, jids) {
  const identities = identitiesOf(participant);
  return (jids || [])
    .filter(Boolean)
    .some((jid) => identities.some((identity) => sameUser(identity, jid)));
}

/** JID yang dipakai untuk menyebut peserta (id grup, bisa PN atau LID). */
export function participantMentionJid(participant) {
  return participant?.id || participant?.phoneNumber || participant?.lid || null;
}

/** Token teks `@nomor` yang cocok dengan `participantMentionJid`. */
export function participantMention(participant) {
  const jid = participantMentionJid(participant);
  return jid ? `@${jidToNumber(jid)}` : '@anggota';
}

/** Nomor telepon peserta untuk ditampilkan di balasan (tanpa tag). */
export function participantNumber(participant) {
  return jidToNumber(participant?.phoneNumber || participant?.id || participant?.lid || '');
}

/**
 * Resolusi target dari mention, pesan yang dibalas, atau nomor di argumen.
 * Mengembalikan peserta grup asli agar ID yang dipakai tetap sesuai mode
 * pengalamatan grup (PN / LID).
 */
export function resolveGroupTargets(msg, args, metadata) {
  const candidates = new Set();

  for (const mention of msg?.mentions || []) {
    if (mention) candidates.add(mention);
  }
  if (msg?.quoted?.sender) candidates.add(msg.quoted.sender);

  for (const arg of args || []) {
    const number = normalizePhone(arg);
    if (number.length >= 6) candidates.add(`${number}@s.whatsapp.net`);
  }

  const targets = new Map();
  const missing = [];

  for (const candidate of candidates) {
    const participant = findGroupParticipant(metadata, candidate);
    if (participant) targets.set(participant.id, participant);
    else missing.push(candidate);
  }

  return { targets: [...targets.values()], missing };
}

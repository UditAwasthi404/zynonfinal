import { describe, expect, it } from 'vitest';
import {
  isAllowedPreviewHost,
  musicLabel,
  normalizeDeezerTrack,
  normalizeItunesTrack,
  normalizeTrackList,
  parseMusicId,
} from './music.normalize';

const deezer = {
  id: 3135556,
  readable: true,
  title: 'Harder, Better, Faster, Stronger',
  link: 'https://www.deezer.com/track/3135556',
  duration: 224,
  preview: 'https://cdnt-preview.dzcdn.net/api/1/1/x.mp3?hdnea=exp=1~hmac=abc',
  artist: { name: 'Daft Punk' },
  album: {
    title: 'Discovery',
    cover_medium: 'https://cdn-images.dzcdn.net/images/cover/a/250x250.jpg',
    cover_big: 'https://cdn-images.dzcdn.net/images/cover/a/500x500.jpg',
  },
};

const itunes = {
  wrapperType: 'track',
  kind: 'song',
  trackId: 697195462,
  trackName: 'One More Time',
  artistName: 'Daft Punk',
  collectionName: 'Discovery',
  trackViewUrl: 'https://music.apple.com/us/album/x?i=697195462',
  previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/p.m4a',
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/a.jpg/100x100bb.jpg',
  trackTimeMillis: 320357,
};

describe('normalizeDeezerTrack', () => {
  it('maps a Deezer search row', () => {
    expect(normalizeDeezerTrack(deezer)).toEqual({
      id: 'deezer:3135556',
      source: 'deezer',
      sourceId: '3135556',
      title: 'Harder, Better, Faster, Stronger',
      artist: 'Daft Punk',
      album: 'Discovery',
      artworkUrl: 'https://cdn-images.dzcdn.net/images/cover/a/500x500.jpg',
      previewUrl: deezer.preview,
      durationSec: 224,
      url: 'https://www.deezer.com/track/3135556',
      videoId: 'deezer:3135556',
      thumbnailUrl: 'https://cdn-images.dzcdn.net/images/cover/a/500x500.jpg',
    });
  });

  it('drops unreadable / malformed rows', () => {
    expect(normalizeDeezerTrack({ ...deezer, readable: false })).toBeNull();
    expect(normalizeDeezerTrack({ ...deezer, title: '  ' })).toBeNull();
    expect(normalizeDeezerTrack({ title: 'x' })).toBeNull();
  });
});

describe('normalizeItunesTrack', () => {
  it('maps an iTunes row and upsizes artwork', () => {
    const t = normalizeItunesTrack(itunes);
    expect(t).toMatchObject({
      id: 'itunes:697195462',
      source: 'itunes',
      title: 'One More Time',
      artist: 'Daft Punk',
      album: 'Discovery',
      durationSec: 320,
      previewUrl: itunes.previewUrl,
      artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/a.jpg/300x300bb.jpg',
    });
  });

  it('skips non-songs', () => {
    expect(normalizeItunesTrack({ ...itunes, kind: 'music-video' })).toBeNull();
    expect(
      normalizeItunesTrack({ ...itunes, wrapperType: 'collection' }),
    ).toBeNull();
  });
});

describe('normalizeTrackList', () => {
  it('drops previewless rows, dedupes and limits', () => {
    const rows = [deezer, deezer, { ...deezer, id: 2, preview: '' }, { ...deezer, id: 3 }, { ...deezer, id: 4 }];
    const out = normalizeTrackList(rows, normalizeDeezerTrack, 2);
    expect(out.map((t) => t.id)).toEqual(['deezer:3135556', 'deezer:3']);
  });

  it('handles non-arrays', () => {
    expect(normalizeTrackList(undefined, normalizeDeezerTrack, 5)).toEqual([]);
  });
});

describe('parseMusicId', () => {
  it('parses namespaced and raw ids', () => {
    expect(parseMusicId('deezer:42')).toEqual({ source: 'deezer', sourceId: '42' });
    expect(parseMusicId('42', 'itunes')).toEqual({ source: 'itunes', sourceId: '42' });
    expect(parseMusicId('spotify:42')).toBeNull();
    expect(parseMusicId('42')).toBeNull();
    expect(parseMusicId('../etc', 'deezer')).toBeNull();
  });
});

describe('helpers', () => {
  it('labels and guards hosts', () => {
    expect(musicLabel({ title: 'A', artist: 'B' })).toBe('A · B');
    expect(isAllowedPreviewHost(deezer.preview)).toBe(true);
    expect(isAllowedPreviewHost(itunes.previewUrl)).toBe(true);
    expect(isAllowedPreviewHost('http://cdnt-preview.dzcdn.net/x.mp3')).toBe(false);
    expect(isAllowedPreviewHost('https://169.254.169.254/latest')).toBe(false);
    expect(isAllowedPreviewHost('https://evil.com/dzcdn.net')).toBe(false);
  });
});

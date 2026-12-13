// Recorded instruments that anybody may have: their makers give them away, to
// be used in anything. The package holds none of them. It knows where each is
// published, and fetches one when a person asks for it by name.
//
// Addresses, sizes and licences are what their makers' pages said on
// 2026-12-13.

/** A recorded instrument, or several, that its makers give away. */
export interface FreeLibrary {
  /** What it is asked for by. */
  readonly id: string
  /** What its makers call it. */
  readonly title: string
  /** What is in it, in one line. */
  readonly holds: string
  /** Where its makers publish it. */
  readonly page: string
  /** Of the archive. */
  readonly address: string
  /** How large the archive is. */
  readonly bytes: number
  readonly licence: string
  readonly licencePage: string
  /** What has to be said wherever it is heard, for one whose licence asks for that. */
  readonly credit: string | null
}

const MB = 2 ** 20
const FREEPATS = 'https://freepats.zenvoid.org'
const RELEASES = 'https://github.com/freepats'

const PUBLIC_DOMAIN = {
  licence: 'CC0 1.0',
  licencePage: 'https://creativecommons.org/publicdomain/zero/1.0/',
  credit: null,
} as const

/** Small ones first within each kind, so that the first that fits is quick to have. */
export const FREE_LIBRARIES: readonly FreeLibrary[] = [
  {
    id: 'upright-piano',
    title: 'Upright Piano KW',
    holds: 'An upright piano in a living room, in two strengths, in stereo',
    page: `${FREEPATS}/Piano/acoustic-grand-piano.html`,
    address: `${FREEPATS}/Piano/UprightPianoKW/UprightPianoKW-SFZ+FLAC-20220221.7z`,
    bytes: 32 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'grand-piano',
    title: 'Salamander Grand Piano V3',
    holds:
      'A concert grand in 16 strengths, every third note recorded, with its hammers and strings',
    page: `${FREEPATS}/Piano/acoustic-grand-piano.html`,
    address: `${FREEPATS}/Piano/SalamanderGrandPiano/SalamanderGrandPiano-SFZ+FLAC-V3+20200602.tar.gz`,
    bytes: 707 * MB,
    licence: 'CC BY 3.0',
    licencePage: 'https://creativecommons.org/licenses/by/3.0/',
    credit: 'Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0',
  },
  {
    id: 'old-piano-small',
    title: 'Old Piano FB, small',
    holds: 'An old piano a little out of tune, as in a bar',
    page: `${FREEPATS}/Piano/honky-tonk-piano.html`,
    address: `${RELEASES}/old-piano-FB/releases/download/2020-04-01/PianoFB-small-SFZ+FLAC-20200401.7z`,
    bytes: 6.2 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'old-piano',
    title: 'Old Piano FB',
    holds: 'An old piano a little out of tune, as in a bar, in more detail',
    page: `${FREEPATS}/Piano/honky-tonk-piano.html`,
    address: `${RELEASES}/old-piano-FB/releases/download/2020-04-01/PianoFB-SFZ+FLAC-20200401.7z`,
    bytes: 34 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'church-organ',
    title: 'Church Organ Emulation',
    holds: 'A pipe organ, recorded from a program that models one',
    page: `${FREEPATS}/Organ/pipe-organ.html`,
    address: `${FREEPATS}/Organ/ChurchOrganEmulation/ChurchOrganEmulation-SFZ-20190924.tar.xz`,
    bytes: 13 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'classical-guitar',
    title: 'Spanish Classical Guitar',
    holds: 'A classical guitar with nylon strings',
    page: `${FREEPATS}/Guitar/acoustic-guitar.html`,
    address: `${FREEPATS}/Guitar/SpanishClassicalGuitar/SpanishClassicalGuitar-SFZ+FLAC-20190618.7z`,
    bytes: 4.5 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'electric-guitar-small',
    title: 'FSBS Electric Guitar Clean #1, small',
    holds: 'A clean electric guitar from the pickup at the bridge',
    page: `${FREEPATS}/ElectricGuitar/clean-electric-guitar.html`,
    address: `${RELEASES}/electric-guitar-FSBS-clean/releases/download/2026-08-07/EGuitarFSBS-clean-bridge-small-SFZ+FLAC-20260807.7z`,
    bytes: 3 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'electric-guitar',
    title: 'FSBS Electric Guitar Clean #1',
    holds: 'A clean electric guitar from the pickup at the bridge, in more detail',
    page: `${FREEPATS}/ElectricGuitar/clean-electric-guitar.html`,
    address: `${RELEASES}/electric-guitar-FSBS-clean/releases/download/2026-08-07/EGuitarFSBS-clean-SFZ+FLAC-20260807.7z`,
    bytes: 118 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'jazz-guitar-small',
    title: 'FSBS Electric Guitar Clean #2 (Jazz), small',
    holds: 'A round, dark electric guitar as jazz has it',
    page: `${FREEPATS}/ElectricGuitar/clean-electric-guitar.html`,
    address: `${RELEASES}/electric-guitar-FSBS-jazz/releases/download/2026-08-07/EGuitarFSBS-jazz-bridge-small-SFZ+FLAC-20260807.7z`,
    bytes: 2.4 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'jazz-guitar',
    title: 'FSBS Electric Guitar Clean #2 (Jazz)',
    holds: 'A round, dark electric guitar as jazz has it, in more detail',
    page: `${FREEPATS}/ElectricGuitar/clean-electric-guitar.html`,
    address: `${RELEASES}/electric-guitar-FSBS-jazz/releases/download/2026-08-07/EGuitarFSBS-jazz-SFZ+FLAC-20260807.7z`,
    bytes: 63 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'finger-bass',
    title: 'Bass Guitar YR, finger',
    holds: 'An electric bass played with the fingers',
    page: `${FREEPATS}/ElectricGuitar/clean-electric-bass.html`,
    address: `${RELEASES}/electric-bass-YR/releases/download/2019-09-30/FingerBassYR-SFZ+FLAC-20190930.7z`,
    bytes: 3.1 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'pick-bass',
    title: 'Bass Guitar YR, pick',
    holds: 'An electric bass played with a pick',
    page: `${FREEPATS}/ElectricGuitar/clean-electric-bass.html`,
    address: `${RELEASES}/electric-bass-YR/releases/download/2019-09-30/PickedBassYR-SFZ+FLAC-20190930.7z`,
    bytes: 2.7 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'harp',
    title: 'Concert Harp',
    holds: 'A concert harp in two strengths',
    page: `${FREEPATS}/OrchestralStrings/harp.html`,
    address: `${FREEPATS}/OrchestralStrings/ConcertHarp/ConcertHarp-SFZ+FLAC-20200702.tar.gz`,
    bytes: 4.8 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'clarinet',
    title: 'Clarinet',
    holds: 'A clarinet, held notes',
    page: `${FREEPATS}/Reed/clarinet.html`,
    address: `${FREEPATS}/Reed/Clarinet1/Clarinet-SFZ-20190818.tar.xz`,
    bytes: 6.7 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'tenor-saxophone-small',
    title: 'Tenor Saxophone, small',
    holds: 'A tenor saxophone, held notes that go round',
    page: `${FREEPATS}/Reed/saxophone.html`,
    address: `${FREEPATS}/Reed/TenorSaxophone/TenorSaxophone-small-SFZ+FLAC-20200717.tar.gz`,
    bytes: 4.7 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'tenor-saxophone',
    title: 'Tenor Saxophone',
    holds: 'A tenor saxophone, held notes that go round, in more detail',
    page: `${FREEPATS}/Reed/saxophone.html`,
    address: `${FREEPATS}/Reed/TenorSaxophone/TenorSaxophone-SFZ+FLAC-20200717.tar.gz`,
    bytes: 31 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'recorder',
    title: 'Wooden Recorder',
    holds: 'A wooden recorder, several takes of each note',
    page: `${FREEPATS}/Wind/recorder.html`,
    address: `${FREEPATS}/Wind/Recorder1/Recorder-SFZ+FLAC-20201205.7z`,
    bytes: 8.9 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'kalimba',
    title: 'Kalimba',
    holds: 'A kalimba, several takes of each note',
    page: `${FREEPATS}/Ethnic/kalimba.html`,
    address: `${FREEPATS}/Ethnic/Kalimba/Kalimba-SFZ-20190723.tar.xz`,
    bytes: 10.3 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'xylophone',
    title: 'Xylophone',
    holds: 'A xylophone with mallets of medium hardness',
    page: `${FREEPATS}/ChromaticPercussion/xylophone.html`,
    address: `${FREEPATS}/ChromaticPercussion/Xylophone1/Xylophone-MediumMallets-SFZ+FLAC-20200706.tar.gz`,
    bytes: 2.3 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'tubular-bells-small',
    title: 'Tubular Bells, small',
    holds: 'Tubular bells as an orchestra has them',
    page: `${FREEPATS}/ChromaticPercussion/tubular-bells.html`,
    address: `${RELEASES}/tubular-bells1/releases/download/2024-11-30/TubularBells-small-SFZ+FLAC-20241130.7z`,
    bytes: 2.1 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'tubular-bells',
    title: 'Tubular Bells',
    holds: 'Tubular bells as an orchestra has them, in more detail',
    page: `${FREEPATS}/ChromaticPercussion/tubular-bells.html`,
    address: `${RELEASES}/tubular-bells1/releases/download/2024-11-30/TubularBells-SFZ+FLAC-20241130.7z`,
    bytes: 13 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'hang',
    title: 'Hang tuned in D minor',
    holds: 'A steel drum played by hand, its few notes in D minor',
    page: `${FREEPATS}/ChromaticPercussion/hang.html`,
    address: `${RELEASES}/hang-D-minor/releases/download/2022-03-30/Hang-D-minor-SFZ+FLAC-20220330.7z`,
    bytes: 13 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'glasses',
    title: 'Glasses of water',
    holds: 'Glasses tuned with water',
    page: `${FREEPATS}/ChromaticPercussion/glass.html`,
    address: `${FREEPATS}/ChromaticPercussion/Glass/Glass-SFZ+FLAC-20191227.7z`,
    bytes: 11 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'timpani',
    title: 'Timpani',
    holds: 'Orchestral kettledrums',
    page: `${FREEPATS}/Percussion/orchestral-percussion.html`,
    address: `${RELEASES}/timpani/releases/download/2024-08-10/Timpani-SFZ+FLAC-20240810.7z`,
    bytes: 8.9 * MB,
    ...PUBLIC_DOMAIN,
  },
  {
    id: 'acoustic-drums',
    title: 'MuldjordKit',
    holds: 'A large drum kit in stereo: two kicks, snare, hi-hat, four toms and five cymbals',
    page: `${FREEPATS}/Percussion/acoustic-drum-kit.html`,
    address: `${RELEASES}/muldjordkit/releases/download/2020-10-18/MuldjordKit-SFZ+FLAC-20201018.7z`,
    bytes: 157 * MB,
    licence: 'CC BY 4.0',
    licencePage: 'https://creativecommons.org/licenses/by/4.0/',
    credit: 'MuldjordKit by Lars Muldjord, CC BY 4.0',
  },
  {
    id: 'chamber-orchestra',
    title: 'VS Chamber Orchestra: Community Edition 1.1.0',
    holds: 'The strings, winds, brass, percussion and keys of a small orchestra',
    page: 'https://github.com/sgossner/VSCO-2-CE/releases/tag/1.1.0',
    address: 'https://github.com/sgossner/VSCO-2-CE/archive/refs/tags/1.1.0.zip',
    bytes: 2300 * MB,
    ...PUBLIC_DOMAIN,
  },
]

/** The free library that is asked for by `id`. */
export function freeLibrary(id: string): FreeLibrary | undefined {
  return FREE_LIBRARIES.find((library) => library.id === id)
}

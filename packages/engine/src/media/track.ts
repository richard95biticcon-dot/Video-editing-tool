/** One video file: its index, how to decode it, and which stored frame covers which moment. */
import { CustomSource, EncodedPacketSink, Input, MATROSKA, MP4, MPEG_TS, QTFF, WEBM, type EncodedPacket, type InputVideoTrack } from 'mediabunny';
import { MediaError, RangeFile, type PieceCache } from './range';

const INDEX_ONLY = { metadataOnly: true };
/**
 * Wanted times often fall exactly between two frames, for example with 60 fps footage in a 30 fps sequence, and some
 * files round their times to a millisecond. Leaning towards the later frame makes the same choice every time.
 */
const LEAN = 0.0006;
/** A picture this small decodes faster on the processor than a graphics card needs to seek, and never runs out of buffers. */
const SMALL = 1_000_000;

/** Frames are told apart by their start time in microseconds, which decoders hand through untouched. */
export const stamp = (packet: EncodedPacket): number => packet.microsecondTimestamp;

let opened = 0;

export class VideoTrack {
  /** Unique per opened file, so a replaced file never shares pictures with the old one. */
  readonly id = `v${++opened}`;
  /** How many decoded frames one reader may hold on to. Hardware decoders stop when too many are kept. */
  readonly room: number;

  private readonly located = new Map<number, EncodedPacket>();
  /** Stretches that could not be decoded, with the good frame shown in their place. */
  private readonly damage: { from: number; to: number; instead: EncodedPacket | null }[] = [];

  private constructor(
    private readonly input: Input,
    private readonly sink: EncodedPacketSink,
    readonly config: VideoDecoderConfig,
    readonly rotation: 0 | 90 | 180 | 270,
    readonly flipped: boolean,
    /** Shown size, after rotation. */
    readonly width: number,
    readonly height: number,
  ) {
    const pixels = (config.codedWidth ?? 1920) * (config.codedHeight ?? 1080);
    this.room = config.hardwareAcceleration === 'prefer-software' ? 16 : pixels > 2_200_000 ? 4 : 6;
  }

  static async open(url: string, cache: PieceCache): Promise<VideoTrack> {
    const file = new RangeFile(url, cache);
    const input = new Input({
      formats: [MP4, QTFF, WEBM, MATROSKA, MPEG_TS],
      source: new CustomSource({ getSize: () => file.size(), read: (start, end) => file.read(start, end), maxCacheSize: 1 << 20, handleUnhandledError: () => {} }),
    });
    try {
      // Asking for the size first keeps "missing" and "server is down" apart from "not a video".
      await file.size();
      if (!(await input.canRead())) throw new MediaError('it is not a video file this app can read', true);
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new MediaError('it has no picture', true);
      const config = await decoderConfig(track);
      const [rotation, flipped, width, height] = await Promise.all([track.getRotation(), track.getFlip(), track.getDisplayWidth(), track.getDisplayHeight()]);
      return new VideoTrack(input, new EncodedPacketSink(track), config, rotation, flipped, width, height);
    } catch (error) {
      input.dispose();
      throw error instanceof MediaError ? error : new MediaError('its index is damaged, so it cannot be opened', true);
    }
  }

  /** The stored frame on screen at `time`, if that has been looked up before. */
  known(time: number): EncodedPacket | undefined {
    return this.located.get(time);
  }

  /** The stored frame on screen at `time`. Before the first and after the last frame, that frame is held. */
  async locate(time: number): Promise<EncodedPacket> {
    const known = this.located.get(time);
    if (known) return known;
    const found = (await this.sink.getPacket(time + LEAN, INDEX_ONLY)) ?? (await this.sink.getFirstPacket(INDEX_ONLY));
    if (!found) throw new MediaError('it has no frames', true);
    const packet = this.playable(found);
    if (!packet) throw new MediaError('none of it could be decoded. The file is probably damaged', true);
    this.located.set(time, packet);
    for (const old of this.located.keys()) {
      if (this.located.size <= 4000) break;
      this.located.delete(old);
    }
    return packet;
  }

  /** Where decoding has to begin to reach a frame. */
  async keyBefore(packet: EncodedPacket): Promise<EncodedPacket> {
    const key = (await this.sink.getKeyPacket(packet.timestamp, { verifyKeyPackets: true })) ?? (await this.sink.getFirstKeyPacket({ verifyKeyPackets: true }));
    if (!key) throw new MediaError('it has no frame that decoding can start from', true);
    return key;
  }

  next(packet: EncodedPacket): Promise<EncodedPacket | null> {
    return this.sink.getNextPacket(packet);
  }

  /** The decoder never hands out this one frame: show the frame before it instead. */
  async skip(packet: EncodedPacket): Promise<void> {
    const before = await this.sink.getPacket(packet.timestamp - 1e-6, INDEX_ONLY);
    this.replace(stamp(packet), stamp(packet) + 1, [before, await this.sink.getNextPacket(packet, INDEX_ONLY)]);
  }

  /** Decoding breaks off on the way to `packet`: hold the last good frame until a key frame that really is one. */
  async skipGroup(packet: EncodedPacket, lastGood: number | null): Promise<void> {
    const key = await this.keyBefore(packet);
    const next = await this.sink.getNextKeyPacket(packet, { verifyKeyPackets: true });
    const before = await this.sink.getPacket(lastGood === null ? key.timestamp - 1e-6 : (lastGood + 1) / 1e6, INDEX_ONLY);
    this.replace(Math.min(stamp(packet), lastGood === null ? stamp(key) : lastGood + 1), next ? stamp(next) : Infinity, [before, next]);
  }

  dispose(): void {
    this.input.dispose();
  }

  /** Uses the first stand-in that is not damaged itself. Without one, `locate` reports the file as damaged. */
  private replace(from: number, to: number, standIns: (EncodedPacket | null)[]): void {
    for (const instead of standIns) {
      this.damage.push({ from, to, instead });
      if (instead && this.playable(instead)) break;
      if (instead !== standIns.at(-1)) this.damage.pop();
    }
    for (const [time, packet] of this.located) {
      const now = this.playable(packet);
      if (now) this.located.set(time, now);
      else this.located.delete(time);
    }
  }

  private playable(packet: EncodedPacket): EncodedPacket | null {
    let found: EncodedPacket | null = packet;
    for (let i = 0; found && i <= this.damage.length; i++) {
      const at = stamp(found);
      const hole = this.damage.find((d) => at >= d.from && at < d.to);
      if (!hole) return found;
      found = hole.instead;
    }
    return null;
  }
}

async function decoderConfig(track: InputVideoTrack): Promise<VideoDecoderConfig> {
  const found = await track.getDecoderConfig();
  const unplayable = new MediaError(`this browser cannot decode its video format${found ? ` (${found.codec})` : ''}. Import it again to make a playable copy`, true);
  if (!found) throw unplayable;
  const { primaries, transfer, matrix, fullRange } = found.colorSpace ?? {};
  // Chromium ignores a colour description with gaps and then guesses, so the gaps are filled with the usual values.
  const colorSpace = { primaries: primaries ?? 'bt709', transfer: transfer ?? 'bt709', matrix: matrix ?? 'bt709', fullRange: fullRange ?? false } as const;
  const config: VideoDecoderConfig = { ...found, colorSpace };
  if ((found.codedWidth ?? 1920) * (found.codedHeight ?? 1080) <= SMALL) {
    const soft: VideoDecoderConfig = { ...config, hardwareAcceleration: 'prefer-software' };
    if ((await VideoDecoder.isConfigSupported(soft)).supported) return soft;
  }
  if (!(await VideoDecoder.isConfigSupported(config)).supported) throw unplayable;
  return config;
}

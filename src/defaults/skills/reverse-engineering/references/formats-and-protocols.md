# Formats and protocols: recovering the data contract

The goal is a spec another person could implement from, plus a parser that
proves it. Samples beat speculation: collect many, including edge cases.

## File formats and save data

1. Gather samples: empty/minimal, typical, maximal, and one-variable-at-a-
   time variants (change one field in the app, save, diff bytes).
2. Identify the container first: magic bytes, known signatures (zip, gzip,
   PNG, SQLite, protobuf, MessagePack, JSON/BSON), entropy map for
   compressed/encrypted regions.
3. Peel layers in order: container → compression (zlib/gzip/lz4/zstd
   headers) → encryption (look for key/IV storage, known-plaintext) →
   structure. Document each layer separately.
4. Map the structure: header fields, version, counts, offsets, lengths,
   alignment/padding, endianness, string encoding, checksums (CRC32,
   Adler, MD5/SHA truncations — test candidates against samples).
5. Write the parser incrementally with a hex editor (ImHex patterns or
   Kaitai Struct) or Python `construct`; after each field, re-check against
   all samples, not just the first.
6. Round-trip test: parse → re-emit → byte-compare (normalising timestamps
   and random IDs). A format is understood when round-trips pass and a
   hand-edited file loads in the original program.
7. Mark unknown fields as unknown with their observed value ranges; never
   invent semantics to fill a table.

## Asset packs and archives

- List entries, compression per entry, index location (head/tail),
  name hashing (common in games: CRC/FNV of path), encryption of the index.
- Extract for study; a compatible writer is the real proof of understanding.

## Network protocols and APIs

- Observe only traffic the user owns or may inspect: own client, own
  server, local test setup. Capture with Wireshark/tshark; for HTTP(S)
  APIs the user controls, mitmproxy with their own device trust.
- Separate layers: transport (TCP/UDP/WebSocket), framing (length prefix,
  delimiter, varint), serialisation (JSON, protobuf — recover field
  numbers from bytes, MessagePack, custom binary), compression, encryption
  (TLS is a boundary: work at the API level, do not break it).
- Recover the state machine: handshake, auth flow (tokens the user owns),
  heartbeat, error codes, versioning. Replay captured requests against a
  test server to confirm which fields matter.
- For undocumented HTTP APIs: enumerate from the client's own calls,
  respect rate limits and terms; document endpoints, payloads, errors.
- Fuzz parsers you own with mutated samples to find validation rules;
  crashes in third-party services are reported, not exploited.

## Spec template

For each format/protocol write: name, version(s) seen, hash of samples,
layer stack, field table (offset, size, type, meaning, confidence),
checksum/compression details, edge cases, open questions. Keep the spec
next to the parser and its tests so they cannot drift apart.

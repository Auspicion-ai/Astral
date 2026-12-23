<!-- Astral-local reference copy of the peer Firmament boundary contract
     (docs/handoff/2026-12-23-astral-firmament/suite-design/docs/specs/firmament.md),
     added by AR-09 so Astral spec cross-references resolve. Firmament is an
     external service; Astral does not own or edit this contract. -->

# Firmament — Per-Component Behavior Contract

- **Status:** DRAFT — per-component contract, 2026-08-31; revised 2026-12-23
  per decisions D-AST-01…10.
- **Tool:** Firmament (PLANNED) — primarily backend/remote tool used to create a
  secure bridge to local instances of other services such as Astral,
  Astrographer, and arbitrary locally-hosted web apps (component registry §4.3).
- **Scope:** this is the top-level architecture contract for Firmament. It pins
  the bridge model (tunnel/address-proxy, live-or-fail in phase 1; optional
  offline fallback cache deferred to a later phase), the mTLS authentication,
  the optional end-to-end encrypted session mode, the static-address
  provisioning, generic bridge targets, and the MCP surface (D4). It is a
  documentation deliverable only — no code, no tests.
- **Authoritative inputs:** `docs/architecture-overview.md` (component registry
  §4, layering §5, cross-cutting principles §6, open questions §8);
  `docs/integration-matrix.md` (directed edges #3/#17/#18, interconnection
  design §4.2, MCP-GUI parity §5, flows §6.2); `docs/decisions.md` (D1–D4,
  FIRMAMENT-AUTH, FIRMAMENT-DATAFLOW, D2-CLARIFICATION, MANAGED-SERVICE-PHASING,
  TOP-LEVEL-ARCH, D4-CARVEOUT-SCOPE, D-AST-01, D-AST-03, D-AST-06, D-AST-07,
  D-AST-08, D-AST-09, D-AST-10); `docs/pending.md` (open item #2).

---

## 1. Status

**DRAFT — per-component contract, 2026-08-31; revised 2026-12-23.**

Firmament is **PLANNED** (component registry §4.3) and is an **external
service outside Provident-Node** (decision D-AST-01). This contract is the
compile-horizon-review deliverable for the Firmament concern. It is derived
from the reviewed proposal and the ACTIVE decisions FIRMAMENT-AUTH and
FIRMAMENT-DATAFLOW (both 2026-08-31), refined by D2-CLARIFICATION and
MANAGED-SERVICE-PHASING, and revised by D-AST-01, D-AST-03, D-AST-06, D-AST-07,
D-AST-08, D-AST-09, and D-AST-10 (2026-12-23). It pins the **bridge model**
(§4.1), the **mTLS authentication** (§4.2), the **optional end-to-end
encrypted session mode** (§4.3), the **static-address provisioning** (§4.4),
the **generic bridge targets** (§4.1.2), and the **MCP surface** (§4.5),
enumerates the **integration contract** (§5), the **fail-states** (§6), and the
**gaps + costs-benefits** (§7) that block finalization. The local bridge client
is a host bridge subsystem/provider port in Provident-Node (decision D-AST-06);
Firmament itself remains an external remote host. Because Firmament is PLANNED,
this contract is a forward contract the tool's own repo must honor once
implemented; it does not assert that any implementation exists.

---

## 2. What the proposal asks

### 2.1 Purpose

Firmament is a **primarily backend/remote tool** used to create a **secure
bridge to local instances** of other services such as Astral, Astrographer, and
arbitrary locally-hosted web apps (component registry §4.3). It is the
interconnection-layer mechanism by which a local, intranet-internal host (D2)
gains a reachable remote presence — most notably giving **Astral a static web
address** that links to the running local host (integration matrix §3.2 #3,
§4.2). It is a **remote/backend** component in Layer 3 (interconnection),
additive and never required for a tool's core local function (D2, D3).
Firmament is an external service outside Provident-Node (decision D-AST-01);
the local bridge client is owned by the local Provident-Node host subsystem
(decision D-AST-06).

### 2.2 Scope

- **In scope:** the bridge model (tunnel/address-proxy, live-or-fail in phase
  1; optional offline fallback cache deferred to a later phase), generic
  bridge targets (Provident app or local web-app), the mTLS authentication, the
  optional end-to-end encrypted session mode (client keypair → authenticated
  public-key handoff to the portaled host), the static-address provisioning,
  the MCP surface (D4), and the security-configuration carve-out (bridge
  credentials/auth, certificate lifecycle, encrypted-session configuration, and
  later-phase cache enablement/keys are GUI-only).
- **Out of scope:** local event transport (that is Augur — decision
  AUGUR-SOLOMON-BOUNDARY); cross-instance peer search (that is Solomon — see
  `docs/specs/solomon.md`); the Provident graph push format (that is the
  Astrographer/Astral/Emerald concern, decision GRAPH-PUSH-FORMAT); the
  enterprise-broker mapping (that is the Augur concern, decision
  BROKER-MAPPING).

### 2.3 Design goals

1. **Secure remote bridge (D3).** Firmament must let a local instance (Astral,
   Astrographer, or another local web-app) be reached from the outside world
   over a secure bridge, giving Astral a static web address (integration matrix
   §6.2).
2. **Local-first preserved (D2).** The bridge must be a **tunnel/address-proxy**
   that forwards connections to the local host **without storing or relaying
   the data** (decision FIRMAMENT-DATAFLOW). This preserves the D2 local-first
   guarantee: the local instance remains the source of truth and the data does
   not transit through Firmament's storage. In phase 1 the tunnel is
   live-or-fail; the offline fallback cache is deferred to a later phase
   (D-AST-08).
3. **Mutual authentication (FIRMAMENT-AUTH).** The bridge authenticates with
   **mutual TLS (mTLS)** — both the Firmament host and the local instance
   present certificates.
4. **Optional end-to-end encrypted session (FIRMAMENT-AUTH, split per
   D-AST-07).** An optional mode where the Firmament host can **NEVER view
   unencrypted web-app data** for a session: the client generates a key-pair on
   initial access and passes the public key to the portaled host through an
   authenticated handoff, and the portaled host sends the data encrypted so
   only the client can read it. This is a separate contract from the offline
   fallback cache (§4.3, §4.1.4).
5. **MCP-GUI parity (D4).** Every non-security design feature must be reachable
   through both the GUI and optionally exposable MCP endpoints. **Bridge
   credentials/authentication, certificate lifecycle, encrypted-session
   configuration, and later-phase cache enablement/keys are the
   security-configuration carve-out and are GUI-only in privileged operator
   panes** (integration matrix §5, D-AST-10).
6. **Managed-service Phase-1 component (MANAGED-SERVICE-PHASING).** Firmament is
   a Phase-1 managed-service component (remote/backend), per decision
   MANAGED-SERVICE-PHASING.

---

## 3. Feasibility verdict

**Verdict: FEASIBLE in principle, but the security complexity (reverse-tunnel /
NAT-traversal) is the dominant risk and must be pinned before implementation.**

Reasoning:

1. **The data-flow decision makes the core tractable.** Decision
   FIRMAMENT-DATAFLOW pins the bridge as a **tunnel/address-proxy** that
   forwards connections without storing/relaying data. This is a well-understood
   pattern (reverse tunnel / NAT-traversal) and preserves D2. The core bridge
   contract (§4.1) is implementable and testable.
2. **mTLS is a mature, implementable mechanism.** Mutual TLS is a standard,
   well-specified authentication mechanism. The mTLS contract (§4.2) is
   implementable with existing TLS tooling. The main risk is certificate
   lifecycle (issuance, rotation, revocation), which this contract pins as
   fail-states (§6).
3. **The end-to-end encrypted session is the highest-risk feature.** The
   optional encrypted session (client keypair → public key to the portaled
   host, encrypted data only the client can read; split from the offline
   fallback cache per D-AST-07) is a substantive cryptographic design problem:
   key generation, authenticated key handoff to the portaled host, per-session
   key binding, static asset/subresource/WebSocket coverage, and the guarantee
   that the Firmament host never holds the private key or plaintext. It is
   feasible but must be pinned precisely (§4.3) and is the primary source of
   fail-states (§6); key lifecycle remains the open design item (§7.4).
4. **Reverse-tunnel / NAT-traversal is the operational risk.** The bridge must
   work when the local instance is behind NAT (the common case for a local
   intranet host). The outbound-connection model (the local bridge subsystem
   dials out to the Firmament host, which then forwards inbound connections) is
   the standard solution and is assumed here (§4.1.2). The local bridge client
   is a host subsystem/provider port in Provident-Node (D-AST-01, D-AST-06);
   the NAT-traversal specifics (keepalive, reconnection, address stability) and
   certificate enrollment/rotation/revocation are not fully pinned and are
   recorded as gaps (§7.3).
5. **Offline cache is deferred in phase 1 (D-AST-08).** The tunnel is
   live-or-fail in phase 1. The later-phase cache uses the option-1 policy
   (disabled by default, encrypted at rest, GUI-only enablement/keys, MCP
   read-only status) and must not leak encrypted-session plaintext (§4.1.4,
   §7.5).
6. **Status caveat.** Firmament is PLANNED and has no folder in this top-level
   repo (decision TOP-LEVEL-ARCH). This contract is the top-level contract the
   tool's own repo must honor; it does not assert that any implementation
   exists.

**Net:** the core bridge (tunnel/address-proxy + mTLS + generic targets) is
feasible and should be pinned now; the local bridge client is a Provident-Node
host subsystem (D-AST-06). The end-to-end encrypted session is feasible but is
the dominant security risk and must be pinned precisely. The NAT-traversal
specifics (with certificate enrollment/lifecycle), the encrypted-session key
lifecycle, and the MCP surface are the gaps that must be resolved before the
contract can be finalized (§7). The offline fallback cache is deferred to a
later phase (D-AST-08).

---

## 4. Behavior contract

This section is the concrete contract a TestWriter can derive states from. It
pins the Firmament behavior. Every method/API, its signature, return shape, and
throw patterns are enumerated. Section numbers are cross-referenced.

### 4.1 Bridge model

#### 4.1.1 Tunnel / address-proxy (FIRMAMENT-DATAFLOW)

- **Model:** the Firmament bridge is a **tunnel/address-proxy**. The remote
  endpoint (Firmament host) forwards connections to the local host **without
  storing or relaying the data** (decision FIRMAMENT-DATAFLOW). The local
  instance remains the source of truth; Firmament is a transport, not a store.
- **Data-flow invariant:** Firmament must never persist the payload of a bridged
  connection. It may forward bytes in transit, but it must not store them.
  Violating this invariant is a fail-state (see §6, fail-state FS-6).
- **D2 preservation:** because the bridge is a tunnel/address-proxy (not a
  relay that stores data), the D2 local-first guarantee is preserved: the local
  instance's data does not transit through Firmament's storage (integration
  matrix §4.2, §6.2).

#### 4.1.2 Connection model and generic targets

- **Outbound dial:** the local instance (Astral, Astrographer, or another local
  web-app) dials **out** to the Firmament host via the local Provident-Node host
  bridge subsystem/provider port (D-AST-01, D-AST-06). This is the standard
  NAT-traversal approach: the local host initiates the connection, so no
  inbound port is required on the local network.
- **Generic bridge target (D-AST-06):** a bridge target is described by
  `BridgeTarget = { targetId: string, kind: "provident-app" | "local-web-app",
  label?: string }`. This replaces the previous `astral | astrographer` enum;
  arbitrary locally-hosted web-apps are first-class targets. A target
  descriptor's `targetId` is stable for the bridge lifetime and is not a secret.
- **Inbound forwarding:** once the bridge is established, the Firmament host
  forwards inbound connections (from remote users) to the local host over the
  established tunnel.
- **Bridge lifecycle:** a bridge is established (dial + mTLS handshake),
  remains open while the local instance is reachable, and is torn down on
  disconnect or failure. See §4.1.3 for the state model.

#### 4.1.3 Bridge state model

- **States:** `disconnected` (no bridge), `connecting` (dial in progress),
  `connected` (bridge established, forwarding), `offline-caching` (later-phase
  cache serving; not reachable in phase 1 per D-AST-08), `failed` (bridge could
  not be established or was torn down by an error).
- **State transitions:** `disconnected → connecting` on connect;
  `connecting → connected` on a successful dial + mTLS handshake;
  `connecting → disconnected` on local cancel/cleanup; `connecting → failed`
  on dial/handshake error; `connected → disconnected` on graceful teardown;
  `connected → failed` on an unrecoverable error; `failed → connecting` on retry;
  later-phase only: `connected → offline-caching` when the local instance is
  unreachable and offline caching is enabled, and `offline-caching →
  connected | disconnected | failed` (see §6). Calling `firmament_connect`
  while `connecting` or `connected` is refused (FS-9).
- **Bridge status is a non-security feature** and is exposed through both the GUI
  and MCP (integration matrix §5: "Bridge status MCP tool").

#### 4.1.4 Optional offline fallback cache (DEFERRED — phase 1)

- **Status:** the offline fallback cache is **deferred in phase 1** (D-AST-08).
  Phase 1 serving is live-or-fail: when the local instance is unreachable the
  bridge reports `failed`/`disconnected` (see §6, FS-2). The later-phase cache
  policy is option 1 (D-AST-08): disabled by default, encrypted at rest,
  enablement and keys handled as GUI-only security configuration, MCP exposes
  read-only cache status/staleness. Cache semantics are otherwise per decision
  FIRMAMENT-DATAFLOW.
- **Cache semantics (later phase):** the cache holds responses from prior
  bridged sessions. When the local instance is offline and caching is enabled,
  the bridge serves cached responses and reports the state as `offline-caching`.
  When caching is disabled, an unreachable local instance is a fail-state (see
  §6, fail-state FS-2).
- **Cache is a data-flow concern (later phase):** the cache is the one place
  Firmament may store data (cached responses). This is an explicit, documented
  exception to the no-store invariant (§4.1.1) and is optional; it must be
  disabled by default and encrypted at rest, with enablement/keys GUI-only
  (D-AST-08). When an end-to-end encrypted session is active, cached responses
  must remain encrypted and must not expose plaintext or private keys to the
  Firmament host (§4.3, §7.5).

### 4.2 mTLS authentication (FIRMAMENT-AUTH)

- **Mechanism:** the bridge authenticates with **mutual TLS (mTLS)** — both the
  Firmament host and the local instance present certificates during the TLS
  handshake (decision FIRMAMENT-AUTH).
- **Certificate requirements:** each side must present a valid certificate
  signed by a trusted CA (or a mutually-trusted CA chain). The handshake
  succeeds only if both sides present valid, trusted certificates.
- **Handshake result:** on success, the bridge is established and the state
  transitions to `connected` (§4.1.3). On failure, the handshake fails and the
  bridge is not established (see §6, fail-state FS-1).
- **Certificate lifecycle:** certificate issuance/enrollment, rotation, and
  revocation are **security-configuration features** hosted in privileged
  operator-gated panes (D-AST-10) and are **GUI-only** (D4 carve-out,
  integration matrix §5). They are NOT exposed through MCP. The trust anchor
  and enrollment contract remain an open design item (§7.3).
- **Local bridge placement:** the local bridge client (outbound dial, mTLS
  client identity, keepalive/reconnect, state machine) is a Provident-Node host
  bridge subsystem/provider port (D-AST-06); Firmament itself remains an
  external service (D-AST-01).
- **D4 carve-out:** bridge authentication/authorization configuration is the
  primary D4 security-configuration carve-out (decision FIRMAMENT-AUTH;
  integration matrix §5).

### 4.3 Optional end-to-end encrypted session mode (FIRMAMENT-AUTH, split per D-AST-07)

- **Purpose:** an optional mode where the Firmament host can **NEVER view
  unencrypted web-app data** for a session (decision FIRMAMENT-AUTH). This was
  previously called "mirroring mode"; D-AST-07 splits it from the offline
  fallback cache (§4.1.4) and renames it "end-to-end encrypted session".
- **Key-pair generation:** the **client** generates a key-pair on **initial
  access** to the bridged service.
- **Public-key handoff:** the client passes the **public key** to the
  **portaled host** (the local instance being bridged) through an authenticated
  handoff; the handoff path must not let the Firmament host substitute a key.
- **Encrypted data flow:** the portaled host sends the data **encrypted** so
  that **only the client** can read it (the client holds the private key; the
  Firmament host never holds the private key or the plaintext). This is an
  application-layer encryption contract between client and portaled host, not a
  transparent byte tunnel.
- **Encrypted-session invariant:** when the end-to-end encrypted session mode is
  active for a session, the Firmament host must never be able to decrypt the
  session's web-app data. It may forward the encrypted bytes, but it must not
  hold the private key or the plaintext. Violating this invariant is a
  fail-state (see §6, fail-state FS-5).
- **Encrypted session is optional:** it is not the default; it is enabled
  per-session or per-bridge by configuration. When not enabled, the bridge
  operates in the standard mTLS-authenticated tunnel mode (§4.2).
- **Encrypted-session configuration is a security-configuration feature** and is
  **GUI-only** in privileged operator-gated panes (D-AST-10). It is NOT exposed
  through MCP.

### 4.4 Static-address provisioning

- **Purpose:** Firmament gives Astral (or another bridged target) a **static web
  address** that links to the running local host (integration matrix §3.2 #3,
  §6.2).
- **Provisioning:** when a local target connects to a Firmament remote (§4.1.2),
  the Firmament host provisions a static address for the bridged local host.
  The address is stable across reconnections (the local host's address does not
  change when the tunnel re-establishes).
- **Address result:** on success, the bridge is reachable at the static address.
  On failure, the address is not provisioned (see §6, fail-state FS-3).
- **Static-address management is a non-security feature** and is exposed through
  both the GUI and MCP (integration matrix §5: "static-address management" GUI
  surface, "Bridge status MCP tool" MCP surface). **Bridge credentials** (the
  auth material for the bridge) are the carve-out and are GUI-only.

### 4.5 MCP surface (D4)

D4 requires MCP-GUI parity for every non-security design feature. Firmament's
MCP surface is enumerated below. **Bridge credentials/authentication,
certificate lifecycle, encrypted-session configuration, and later-phase offline
cache enablement/keys are security-configuration features and are GUI-only in
privileged operator-gated panes** (D4 carve-out, integration matrix §5,
D-AST-10). They are NOT MCP-exposed. Module/application tools use first-class
`mcpExposed`/`guiOnly`/`adminOnly` metadata enforced by MCP filtering
(D-AST-10).

#### 4.5.1 MCP tools (enumerated)

| Tool | Signature | Return shape | Throw patterns |
| --- | --- | --- | --- |
| `firmament_bridge_status` | `() → BridgeStatus` | `BridgeTarget = { targetId: string, kind: ("provident-app"\|"local-web-app"), label?: string }`; `BridgeStatus = { bridgeId, state: ("disconnected"\|"connecting"\|"connected"\|"offline-caching"\|"failed"), target: BridgeTarget, staticAddress?: string, encryptedSession: boolean }` | Throws on: no bridge configured for the queried target (FS-7). Does NOT throw on `disconnected`/`connecting`/`offline-caching`/`failed` states — those are valid states, not errors. (`offline-caching` is unreachable in phase 1 per D-AST-08.) |
| `firmament_connect` | `(target: BridgeTarget) → BridgeStatus` | `BridgeStatus` (as above) | Throws on: mTLS handshake failure (FS-1); invalid/unknown `target` descriptor (FS-8); bridge already connected or connecting (FS-9). |
| `firmament_disconnect` | `(bridgeId: string) → BridgeStatus` | `BridgeStatus` (as above) | Throws on: invalid/unknown `bridgeId` (FS-10); bridge not connected (FS-11). |
| `firmament_static_address` | `(bridgeId: string) → StaticAddressResult` | `StaticAddressResult = { bridgeId, staticAddress: string, provisioned: boolean }` | Throws on: invalid/unknown `bridgeId` (FS-10); static address unavailable (FS-3); bridge not connected (FS-11). |
| `firmament_offline_cache_status` (later phase; DEFERRED in phase 1) | `(bridgeId: string) → CacheStatus` | `CacheStatus = { bridgeId, offlineCaching: boolean, encrypted: boolean, stale: boolean }` | Throws on: invalid/unknown `bridgeId` (FS-10); offline caching not supported for the bridge (FS-12). Phase 1 returns/throws as unsupported (FS-12); later phase is read-only status (enablement/keys are GUI-only, D-AST-08). |

#### 4.5.2 GUI surface (parity)

The GUI exposes the same non-security features as the MCP tools: a bridge-status
UI (equivalent to `firmament_bridge_status`), connect/disconnect controls
(equivalent to `firmament_connect` / `firmament_disconnect`), and static-address
management (equivalent to `firmament_static_address`). In the later phase it
additionally exposes read-only cache status. Security-configuration features
that are MCP-blocked live in privileged operator-gated panes (D-AST-10): bridge
credentials/authentication, certificate lifecycle (issuance/enrollment/
rotation/revocation), end-to-end encrypted-session configuration, and
later-phase offline-cache enablement/keys.

#### 4.5.3 D4 parity rule

Any non-security feature reachable through only one surface (GUI or MCP) is a
D4 violation and a review finding (integration matrix §5). The security carve-out
for Firmament is: **bridge credentials/authentication, certificate lifecycle,
end-to-end encrypted-session configuration, and later-phase offline-cache
enablement/keys** (integration matrix §5; decisions FIRMAMENT-AUTH, D-AST-07,
D-AST-08, D-AST-10).

---

## 5. Integration contract

Each of Firmament's directed edges from the integration matrix (§3.2). Mechanism
legend: `BRIDGE` = Firmament bridge.

### 5.1 Edge #3 — Astral → Firmament (data)

- **Direction:** Astral → Firmament.
- **Mechanism:** `BRIDGE`.
- **Integration status:** PLANNED.
- **Value:** Astral connects to a Firmament remote to gain a **static web
  address** linking to the running local host (integration matrix §3.2 #3, §6.2).
- **Contract:** Astral's local Provident-Node host bridge subsystem dials out
  to the Firmament host (§4.1.2, D-AST-06), authenticates via mTLS (§4.2), and
  receives a static address (§4.4) using a `provident-app` bridge target.
  Remote users reach the local wiki through the Firmament-provided address.
  The bridge is authenticated via GUI-only security configuration in privileged
  operator panes (D4 carve-out, integration matrix §6.2 step 3, D-AST-10). This
  is the flagship Firmament flow (integration matrix §6.2: local wiki gains a
  public address).

### 5.2 Edge #17 — Firmament → Astral (data)

- **Direction:** Firmament → Astral.
- **Mechanism:** `BRIDGE`.
- **Integration status:** PLANNED.
- **Value:** secure bridge to the local Astral instance (integration matrix §3.2
  #17).
- **Contract:** Firmament forwards inbound connections to the local Astral
  instance over the established tunnel (§4.1.2). This is the reverse direction
  of edge #3: Astral dials out (#3), Firmament forwards inbound traffic to
  Astral (#17). The two edges form the bidirectional bridge.

### 5.3 Edge #18 — Firmament → Astrographer (data)

- **Direction:** Firmament → Astrographer.
- **Mechanism:** `BRIDGE`.
- **Integration status:** PLANNED.
- **Value:** secure bridge to the local Astrographer instance (integration matrix
  §3.2 #18).
- **Contract:** Firmament forwards inbound connections to the local Astrographer
  instance over the established tunnel (§4.1.2). The bridge model, mTLS
  authentication, and optional end-to-end encrypted session mode apply
  identically to Astrographer as to Astral (§4.1–§4.3). The encrypted-session
  public-key handoff (§4.3) is specified against the "Astral portaled host" in
  decision FIRMAMENT-AUTH; for edge #18 the portaled host is the Astrographer
  instance, and the same handoff/encryption contract applies. A generic
  `local-web-app` bridge target uses the same contract for arbitrary
  locally-hosted web apps (D-AST-06).

**Augur surface (out of scope).** Firmament has **no Augur surface**. It is a
bridge/transport tool, not a local event producer or consumer; it neither
publishes nor subscribes to suite events (edges #5/#6). Local event transport is
Augur's concern (decision AUGUR-SOLOMON-BOUNDARY), and Firmament's bridge
activity is not surfaced as events in this contract.

---

## 6. Fail-states

Every documented fail-state. Each is a state a TestWriter can derive a test
from. Cross-references to the relevant contract sections.

| ID | Fail-state | Trigger | Contract behavior | Section |
| --- | --- | --- | --- | --- |
| **FS-1** | mTLS handshake failure | Either side presents a missing, invalid, expired, or untrusted certificate during the TLS handshake | The handshake fails; the bridge is NOT established; state transitions `connecting → failed` (or returns to `disconnected` on cancel). `firmament_connect` throws. | §4.1.3, §4.2, §4.5.1 |
| **FS-2** | Bridge offline (local target unreachable) | The local target becomes unreachable after the bridge was established | Phase 1 (cache deferred, D-AST-08): the bridge reports `failed`/`disconnected`; `firmament_bridge_status` does NOT throw (it reports the state). Later phase: if offline caching is enabled, the bridge serves cached responses and reports `offline-caching` (a valid state); otherwise `failed`/`disconnected`. | §4.1.3, §4.1.4, §4.5.1 |
| **FS-3** | Static address unavailable | The Firmament host cannot provision a static address for the bridged local host (e.g. address pool exhausted, provisioning service down) | The address is not provisioned; `firmament_static_address` throws. The bridge itself may still be connected. | §4.4, §4.5.1 |
| **FS-4** | Encrypted-session key mismatch | The client's public key does not match the private key used to decrypt, or the portaled host encrypts with a key the client cannot decrypt | The client cannot decrypt the session data; the session is unusable. This is a fail-state of the encrypted session. | §4.3 |
| **FS-5** | Encrypted-session invariant violation | The Firmament host holds the private key or plaintext for an end-to-end encrypted session | This violates the encrypted-session invariant (Firmament host can never view unencrypted data). It is a fail-state and a security finding. | §4.3 |
| **FS-6** | No-store invariant violation | Firmament persists the payload of a bridged connection outside the explicit later-phase offline fallback cache | This violates the tunnel/address-proxy no-store invariant. It is a fail-state and a security finding. | §4.1.1, §4.1.4 |
| **FS-7** | No bridge configured | `firmament_bridge_status` called for a target with no bridge configured | `firmament_bridge_status` throws. | §4.5.1 |
| **FS-8** | Invalid/unknown bridge target | `firmament_connect` called with a malformed/unknown `BridgeTarget` descriptor (including bad `targetId`/`kind`) | `firmament_connect` throws. | §4.1.2, §4.5.1 |
| **FS-9** | Bridge already connected | `firmament_connect` called while the bridge is `connected` or `connecting` | `firmament_connect` throws. | §4.1.3, §4.5.1 |
| **FS-10** | Invalid/unknown bridgeId | `firmament_disconnect`/`firmament_static_address`/`firmament_offline_cache_status` called with a `bridgeId` that is not a known bridge | The tool throws. | §4.5.1 |
| **FS-11** | Bridge not connected | `firmament_disconnect`/`firmament_static_address` called while the bridge is not `connected` | The tool throws. | §4.5.1 |
| **FS-12** | Offline caching not supported | Phase 1 (`firmament_offline_cache_status` called while cache is deferred, D-AST-08); later phase, called for a bridge that does not support offline caching | The tool throws. | §4.1.4, §4.5.1 |

---

## 7. Gaps + costs-benefits

The open questions that block finalization, and the cost/benefit of resolving
them. These are the Firmament-specific instances of the top-level open items in
`docs/pending.md` (#2 MCP surface per tool) plus
Firmament-specific gaps.

### 7.1 MCP surface (top-level open item #2)

- **Gap:** the exact MCP surface per tool is not yet enumerated at the top level
  (`docs/pending.md` #2). This contract pins a proposed Firmament MCP surface
  (§4.5.1), but it is a proposal, not a ratified top-level enumeration.
- **Cost of resolving:** a top-level enumeration of each tool's MCP tools and
  their signatures, so D4 parity can be verified across the suite.
- **Benefit of resolving:** consistent, verifiable D4 parity; lets a TestWriter
  derive the full MCP state set for Firmament.
- **Recommendation:** ratify the §4.5.1 surface as part of the top-level MCP
  enumeration.

### 7.2 D4 security-configuration carve-out scope — RESOLVED (decision
D4-CARVEOUT-SCOPE)

- **Status:** the precise set of "security configuration features" blocked from MCP
  is the minimum set (Firmament auth, Augur broker creds, TLS/secret management) +
  per-tool additions. This contract pins the Firmament-specific carve-out as
  bridge credentials/authentication, certificate lifecycle, end-to-end
  encrypted-session configuration, and later-phase offline-cache
  enablement/keys, hosted in privileged operator-gated panes; MCP exposes
  read-only status tools only (§4.5.3, D-AST-07, D-AST-08, D-AST-10). This
  resolves `docs/pending.md` #10.
- **Remaining work:** confirm the Firmament-specific carve-out is consistent
  with the suite-wide enumeration and implement per-tool metadata enforcement
  (D-AST-10).
- **Benefit of resolving:** consistent D4 enforcement across the suite.

### 7.3 NAT-traversal / reverse-tunnel specifics, certificate enrollment, and generic targets

- **Resolved by ruling:** the local bridge client is a Provident-Node host
  bridge subsystem/provider port with outbound dial, mTLS client identity,
  keepalive/reconnect, state machine, and operator-origin GUI configuration
  (D-AST-01, D-AST-06). Bridge targets are generic (`provident-app` or
  `local-web-app` descriptors), replacing the `astral|astrographer` enum.
- **Gap:** the NAT-traversal specifics are still not fully pinned: keepalive
  interval, reconnection policy, address stability across reconnects, behavior
  when the local network's NAT changes, and the mTLS trust anchor /
  certificate enrollment / rotation / revocation protocol.
- **Cost of resolving:** design decisions on tunnel keepalive/reconnect
  semantics, their interaction with the static-address guarantee (§4.4), and
  the certificate lifecycle.
- **Benefit of resolving:** deterministic, testable bridge lifecycle behavior
  behind NAT (the common case for a local intranet host) and a usable mTLS
  enrollment/rotation/revocation path.
- **Recommendation:** resolve before implementation; affects §4.1.3, §4.2,
  §4.4, and §7.4.

### 7.4 End-to-end encrypted-session key lifecycle

- **Gap:** the end-to-end encrypted session mode (§4.3, split from the offline
  fallback cache per D-AST-07) pins key-pair generation and public-key handoff,
  but the key lifecycle is not fully specified: authenticated handoff path,
  key rotation, revocation, per-session vs per-bridge key binding, coverage of
  static assets/subresources/WebSockets, and recovery when the client's private
  key is lost.
- **Cost of resolving:** a cryptographic design decision on the encrypted
  session key lifecycle.
- **Benefit of resolving:** a complete, testable encrypted-session contract and
  a defined recovery path for lost keys.
- **Recommendation:** resolve before implementation; this is the highest-risk
  feature (§3) and its key lifecycle is a fail-state source (§6, FS-4/FS-5).

### 7.5 Offline-cache interaction with encrypted sessions — RESOLVED/DEFERRED (D-AST-07, D-AST-08)

- **Status:** D-AST-07 splits the offline fallback cache from the end-to-end
  encrypted session. D-AST-08 defers the cache from phase 1; the later-phase
  cache policy is option 1: disabled by default, encrypted at rest, enablement
  and keys GUI-only, MCP read-only status/staleness. Cached responses under an
  active encrypted session must remain encrypted and must not expose plaintext
  or private keys to the Firmament host (§4.1.4, §4.3).
- **Remaining follow-up (later phase):** concrete cache storage/encryption/key
  ownership design; no cache work is required in phase 1.

---

## 8. Cross-references

- `docs/architecture-overview.md` — component registry §4.3 (Firmament
  PLANNED), layering §5.3 (interconnection layer), cross-cutting principles §6,
  open questions §8.
- `docs/integration-matrix.md` — directed edges §3.2 (#3/#17/#18),
  interconnection design §4.2 (Firmament), MCP-GUI parity §5, flows §6.2 (local
  wiki gains a public address).
- `docs/decisions.md` — D1–D4, FIRMAMENT-AUTH, FIRMAMENT-DATAFLOW,
  D2-CLARIFICATION, MANAGED-SERVICE-PHASING, TOP-LEVEL-ARCH, D4-CARVEOUT-SCOPE,
  D-AST-01, D-AST-03, D-AST-06, D-AST-07, D-AST-08, D-AST-09, D-AST-10.
- `docs/pending.md` — open item #2 (MCP surface per tool).
- `docs/specs/astral.md` — the Astral contract; §4.4 bridge boundary,
  §4.5 MCP surface.
- `docs/specs/astral-mvp-design.md` — Astral minimal design; deployment modes,
  viewer roles, public presentation, TLS hybrid.
- `docs/specs/solomon.md` — the sibling interconnection-layer contract; §7.2
  (how a local instance reaches remote peers) references the Firmament bridge as
  a possible reach mechanism.

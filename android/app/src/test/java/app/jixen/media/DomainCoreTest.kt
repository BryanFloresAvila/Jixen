package app.jixen.media

import app.jixen.media.data.diagnostics.ErrorRingBuffer
import app.jixen.media.domain.crypto.LiveStreamSigner
import app.jixen.media.domain.crypto.PortalCipher
import app.jixen.media.domain.hls.HlsManifestRewriter
import app.jixen.media.domain.hls.HlsSequenceState
import app.jixen.media.domain.parser.M3uParser
import app.jixen.media.domain.security.OriginValidator
import app.jixen.media.domain.security.SsrfGuard
import app.jixen.media.presentation.RemoteKeyMapper
import app.jixen.media.server.LoopbackSockets
import java.net.Inet4Address
import java.net.Socket
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DomainCoreTest {
    private val keyHex = "db5ddfdb869cff5e1beffe1cd37fdadb4f7fdfcdde69dd5b"

    @Test
    fun portalCipherMatchesNodeVectorAndRoundTrips() {
        val plain = """{"hello":"jixen"}"""
        val expectedHex = "7946344d75646a504e4f50513041336d49597a4b77796a73474f785a6b443079"
        val encrypted = PortalCipher.encryptBody(plain, keyHex)
        assertEquals(expectedHex, encrypted)
        assertEquals(plain, PortalCipher.decryptBlob(encrypted, keyHex))
    }

    @Test
    fun portalCipherHelpersWork() {
        assertEquals("5d41402abc4b2a76b9719d911017c592", PortalCipher.md5Hex("hello"))
        val sample = "https://example.com/a/b?x=1&y=2"
        val b64u = PortalCipher.base64UrlEncode(sample)
        assertFalse(b64u.contains('='))
        assertEquals(sample, PortalCipher.base64UrlDecode(b64u))
        assertEquals(16, PortalCipher.randomHex(8).length)
        assertTrue(Regex("^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")
            .matches(PortalCipher.randomUuidV4()))
    }

    @Test
    fun liveStreamSignerMatchesNodeSignO3Vectors() {
        assertEquals(
            "726d11398a310a0324073aa16ab09c5d",
            LiveStreamSigner.signO3("0123456789abcdef0123456789abcdef", 1700000000000L),
        )
        assertEquals(
            "38905ce2f46ee9d26a70ce909b76bee3",
            LiveStreamSigner.signO3("", 1765670400000L),
        )
    }

    @Test
    fun m3uParserExtractsAttributesAndExtGrp() {
        val sample = """
            #EXTM3U
            #EXTINF:-1 tvg-logo="https://img/a.png" group-title="Deportes",ESPN HD
            https://cdn.example.com/espn.m3u8
            #EXTINF:-1 tvg-name="Noticias Uno",
            #EXTGRP:Noticias
            http://cdn.example.com/n1.ts
        """.trimIndent()
        val channels = M3uParser.parse(sample)
        assertEquals(2, channels.size)
        assertEquals("ESPN HD", channels[0].name)
        assertEquals("Deportes", channels[0].group)
        assertEquals("https://img/a.png", channels[0].logo)
        assertEquals("m3u_1", channels[0].channelCode)
        assertEquals("Noticias Uno", channels[1].name)
        assertEquals("Noticias", channels[1].group)
        assertEquals("m3u_2", channels[1].channelCode)
    }

    @Test
    fun ssrfGuardBlocksPrivateAndAllowsPublic() {
        val blocked = listOf(
            "",
            "127.0.0.1",
            "192.168.1.1",
            "10.0.0.1",
            "172.16.0.5",
            "100.64.0.1",
            "169.254.169.254",
            "localhost",
            "tv.local",
            "[::1]",
            "::ffff:127.0.0.1",
            "::ffff:7f00:0001",
            "fe80::1",
            "fc00::1",
        )
        for (h in blocked) {
            assertTrue("Expected SSRF block for $h", SsrfGuard.isPrivateHostOrIp(h))
        }
        assertFalse(SsrfGuard.isPrivateHostOrIp("8.8.8.8"))
        assertFalse(SsrfGuard.isPrivateHostOrIp("cdn.example.com"))
    }

    @Test
    fun originValidatorMatchesAllowlist() {
        assertFalse(OriginValidator.isAllowed("https://evil.com"))
        assertTrue(OriginValidator.isAllowed(""))
        assertTrue(OriginValidator.isAllowed(null))
        assertTrue(OriginValidator.isAllowed("null"))
        assertTrue(OriginValidator.isAllowed("file://"))
        assertTrue(OriginValidator.isAllowed("http://127.0.0.1:18551"))
        assertTrue(OriginValidator.isAllowed("http://localhost:8080"))
    }

    @Test
    fun errorRingBufferCapsAt50AndRedactsSecrets() {
        val ring = ErrorRingBuffer()
        for (i in 0 until 60) {
            ring.record("test", "err-$i token=secret123 auth=abc Bearer xyz.123")
        }
        val items = ring.list()
        assertEquals(50, items.size)
        val last = items.last().msg
        assertFalse(last.contains("secret123"))
        assertFalse(last.contains("Bearer xyz.123"))
        assertTrue(last.contains("[redacted]"))
        ring.clear()
        assertEquals(0, ring.list().size)
    }

    @Test
    fun hlsRewriterRewritesUrlsAndTracksMonotonicSequence() {
        val manifest = """
            #EXTM3U
            #EXT-X-VERSION:3
            #EXT-X-TARGETDURATION:4
            #EXT-X-MEDIA-SEQUENCE:10
            #EXT-X-KEY:METHOD=AES-128,URI="key.bin"
            #EXTINF:4.0,
            seg1.ts
            #EXTINF:4.0,
            seg2.ts
            #EXTINF:4.0,
            seg3.ts
            #EXTINF:4.0,
            seg4.ts
            #EXTINF:4.0,
            seg5.ts
        """.trimIndent()

        val seqState = HlsSequenceState()
        val rewritten = HlsManifestRewriter.rewrite(
            manifest = manifest,
            baseUrl = "https://cdn.example.com/live/index.m3u8",
            isLive247 = true,
            isLive = true,
            seqState = seqState,
        ) { url -> "http://127.0.0.1:9999/hls/tok/$url" }

        assertTrue(rewritten.contains("URI=\"http://127.0.0.1:9999/hls/tok/https://cdn.example.com/live/key.bin\""))
        assertTrue(rewritten.contains("#EXT-X-START:TIME-OFFSET=-15"))
        assertTrue(rewritten.contains("http://127.0.0.1:9999/hls/tok/https://cdn.example.com/live/seg5.ts"))
    }

    @Test
    fun remoteKeyMapperMapsCoreKeys() {
        assertEquals(461, RemoteKeyMapper.map(4)?.code)   // KEYCODE_BACK
        assertEquals(38, RemoteKeyMapper.map(19)?.code)   // DPAD_UP
        assertEquals(13, RemoteKeyMapper.map(23)?.code)   // DPAD_CENTER
        assertEquals(10252, RemoteKeyMapper.map(85)?.code) // MEDIA_PLAY_PAUSE
        assertNotNull(RemoteKeyMapper.map(166))            // CHANNEL_UP
    }

    @Test
    fun loopbackSocketsBindIpv4() {
        assertTrue(LoopbackSockets.IPV4_LOOPBACK is Inet4Address)
        assertEquals("127.0.0.1", LoopbackSockets.IPV4_LOOPBACK.hostAddress)
        LoopbackSockets.bind(0).use { server ->
            val port = server.localPort
            assertTrue(port > 0)
            val acceptor = Thread {
                server.accept().use { /* accepted */ }
            }.apply { isDaemon = true; start() }
            Socket("127.0.0.1", port).use { sock ->
                assertTrue(sock.isConnected)
            }
            acceptor.join(2000)
        }
    }
}

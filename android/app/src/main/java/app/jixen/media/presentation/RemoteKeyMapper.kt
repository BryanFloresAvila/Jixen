package app.jixen.media.presentation

data class MappedKey(val code: Int, val key: String)

object RemoteKeyMapper {
    // Standard Android KeyEvent integer constants (kept pure so JVM tests run without Android runtime).
    private const val KEYCODE_0 = 7
    private const val KEYCODE_9 = 16
    private const val KEYCODE_BACK = 4
    private const val KEYCODE_ESCAPE = 111
    private const val KEYCODE_DPAD_UP = 19
    private const val KEYCODE_DPAD_DOWN = 20
    private const val KEYCODE_DPAD_LEFT = 21
    private const val KEYCODE_DPAD_RIGHT = 22
    private const val KEYCODE_DPAD_CENTER = 23
    private const val KEYCODE_ENTER = 66
    private const val KEYCODE_NUMPAD_ENTER = 160
    private const val KEYCODE_MEDIA_PLAY_PAUSE = 85
    private const val KEYCODE_MEDIA_STOP = 86
    private const val KEYCODE_MEDIA_REWIND = 89
    private const val KEYCODE_MEDIA_FAST_FORWARD = 90
    private const val KEYCODE_MEDIA_PLAY = 126
    private const val KEYCODE_MEDIA_PAUSE = 127
    private const val KEYCODE_CHANNEL_UP = 166
    private const val KEYCODE_CHANNEL_DOWN = 167

    fun map(keyCode: Int): MappedKey? = when (keyCode) {
        KEYCODE_BACK, KEYCODE_ESCAPE -> MappedKey(461, "Back")
        KEYCODE_DPAD_UP -> MappedKey(38, "ArrowUp")
        KEYCODE_DPAD_DOWN -> MappedKey(40, "ArrowDown")
        KEYCODE_DPAD_LEFT -> MappedKey(37, "ArrowLeft")
        KEYCODE_DPAD_RIGHT -> MappedKey(39, "ArrowRight")
        KEYCODE_DPAD_CENTER, KEYCODE_ENTER, KEYCODE_NUMPAD_ENTER -> MappedKey(13, "Enter")
        KEYCODE_MEDIA_PLAY_PAUSE -> MappedKey(10252, "MediaPlayPause")
        KEYCODE_MEDIA_PLAY -> MappedKey(415, "MediaPlay")
        KEYCODE_MEDIA_PAUSE -> MappedKey(19, "MediaPause")
        KEYCODE_MEDIA_STOP -> MappedKey(413, "MediaStop")
        KEYCODE_MEDIA_FAST_FORWARD -> MappedKey(417, "MediaFastForward")
        KEYCODE_MEDIA_REWIND -> MappedKey(412, "MediaRewind")
        KEYCODE_CHANNEL_UP -> MappedKey(427, "ChannelUp")
        KEYCODE_CHANNEL_DOWN -> MappedKey(428, "ChannelDown")
        in KEYCODE_0..KEYCODE_9 -> {
            val digit = keyCode - KEYCODE_0
            MappedKey(48 + digit, digit.toString())
        }
        else -> null
    }
}

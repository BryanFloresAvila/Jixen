package app.jixen.media.data.storage

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class JsonFileStore(val baseDir: File) {
    private val lock = Any()

    init {
        if (!baseDir.exists()) {
            baseDir.mkdirs()
        }
    }

    fun readObject(fileName: String): JSONObject? = synchronized(lock) {
        val file = File(baseDir, fileName)
        if (!file.exists()) return null
        return try {
            JSONObject(file.readText(Charsets.UTF_8))
        } catch (_: Throwable) {
            null
        }
    }

    fun readArray(fileName: String): JSONArray? = synchronized(lock) {
        val file = File(baseDir, fileName)
        if (!file.exists()) return null
        return try {
            JSONArray(file.readText(Charsets.UTF_8))
        } catch (_: Throwable) {
            null
        }
    }

    fun writeText(fileName: String, content: String): Boolean = synchronized(lock) {
        return try {
            if (!baseDir.exists()) baseDir.mkdirs()
            val target = File(baseDir, fileName)
            val tmp = File(baseDir, "$fileName.tmp")
            tmp.writeText(content, Charsets.UTF_8)
            if (!tmp.renameTo(target)) {
                target.writeText(content, Charsets.UTF_8)
                tmp.delete()
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun writeObject(fileName: String, obj: JSONObject): Boolean =
        writeText(fileName, obj.toString())

    fun delete(fileName: String) = synchronized(lock) {
        try {
            File(baseDir, fileName).delete()
        } catch (_: Throwable) {
        }
    }
}

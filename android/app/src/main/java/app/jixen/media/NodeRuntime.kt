package app.jixen.media

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean

object NodeRuntime {
    private const val TAG = "JixenNodeRuntime"
    private const val SERVICE_ASSET_DIR = "service"
    private const val SERVICE_MANIFEST = "$SERVICE_ASSET_DIR/service-manifest.json"
    private const val STAMP_FILE = ".stamp"

    private val started = AtomicBoolean(false)
    private val libsLoaded = AtomicBoolean(false)

    @Volatile
    private var lastError: String = ""

    private external fun startNodeWithArguments(
        arguments: Array<String>,
        dataDir: String,
        cacheDir: String,
        workDir: String
    ): Int

    private fun ensureLibrariesLoaded(): Boolean {
        if (libsLoaded.get()) return true
        return try {
            System.loadLibrary("node")
            System.loadLibrary("jixen_node_bridge")
            libsLoaded.set(true)
            true
        } catch (t: Throwable) {
            lastError = t.message ?: t.javaClass.simpleName
            Log.e(TAG, "Failed to load native Node libraries", t)
            false
        }
    }

    fun ensureStarted(context: Context): Boolean {
        val appContext = context.applicationContext
        if (started.get()) return true
        if (!started.compareAndSet(false, true)) return true

        if (!ensureLibrariesLoaded()) {
            started.set(false)
            return false
        }

        val serviceDir = File(appContext.filesDir, "jixen-service")
        val dataDir = File(appContext.filesDir, "jixen-data")
        val cacheDir = File(appContext.cacheDir, "jixen-tmp")

        val thread = Thread({
            try {
                if (!dataDir.exists()) dataDir.mkdirs()
                if (!cacheDir.exists()) cacheDir.mkdirs()

                val indexJs = extractServiceAssets(appContext, serviceDir)
                Log.i(TAG, "Launching Node service from ${indexJs.absolutePath}")
                val rc = startNodeWithArguments(
                    arrayOf("node", indexJs.absolutePath),
                    dataDir.absolutePath,
                    cacheDir.absolutePath,
                    serviceDir.absolutePath
                )
                Log.w(TAG, "Node service exited with code=$rc")
            } catch (t: Throwable) {
                lastError = t.message ?: t.javaClass.simpleName
                Log.e(TAG, "Node service crashed", t)
                started.set(false)
            }
        }, "jixen-node-service")

        thread.isDaemon = true
        thread.start()
        return true
    }

    fun isStarted(): Boolean = started.get()

    fun getLastError(): String = lastError

    private fun extractServiceAssets(context: Context, targetDir: File): File {
        val assets = context.assets
        val manifestRaw = assets.open(SERVICE_MANIFEST).bufferedReader(Charsets.UTF_8).use { it.readText() }
        val manifest = JSONObject(manifestRaw)
        val expectedStamp = manifest.optString("sha256", "")
        val files = manifest.getJSONArray("files")

        val stampFile = File(targetDir, STAMP_FILE)
        val indexFile = File(targetDir, "index.js")
        if (
            expectedStamp.isNotEmpty() &&
            stampFile.exists() &&
            indexFile.exists() &&
            stampFile.readText(Charsets.UTF_8).trim() == expectedStamp
        ) {
            return indexFile
        }

        if (targetDir.exists()) {
            targetDir.deleteRecursively()
        }
        targetDir.mkdirs()

        for (i in 0 until files.length()) {
            val rel = files.getString(i).trimStart('/')
            if (rel.isEmpty() || rel.contains("..")) continue

            val outFile = File(targetDir, rel)
            outFile.parentFile?.mkdirs()

            assets.open("$SERVICE_ASSET_DIR/$rel").use { input ->
                FileOutputStream(outFile).use { output ->
                    input.copyTo(output, bufferSize = 16 * 1024)
                }
            }
        }

        if (expectedStamp.isNotEmpty()) {
            stampFile.writeText(expectedStamp, Charsets.UTF_8)
        }
        return indexFile
    }
}

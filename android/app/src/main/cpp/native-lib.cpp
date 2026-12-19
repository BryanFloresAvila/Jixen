#include <jni.h>
#include <android/log.h>
#include <cstdlib>
#include <cstring>
#include <node.h>
#include <pthread.h>
#include <string>
#include <unistd.h>
#include <vector>

#define LOG_TAG "JixenNode"

namespace {

int pfd_stdout[2] = {-1, -1};
int pfd_stderr[2] = {-1, -1};
pthread_t thr_stdout;
pthread_t thr_stderr;
bool log_redirected = false;

void* log_thread_fn(void* arg) {
    const bool is_err = (arg != nullptr);
    const int fd = is_err ? pfd_stderr[0] : pfd_stdout[0];
    const int prio = is_err ? ANDROID_LOG_ERROR : ANDROID_LOG_INFO;

    char buf[1024];
    ssize_t n;
    while ((n = read(fd, buf, sizeof(buf) - 1)) > 0) {
        if (buf[n - 1] == '\n') {
            buf[n - 1] = '\0';
        } else {
            buf[n] = '\0';
        }
        __android_log_write(prio, LOG_TAG, buf);
    }
    return nullptr;
}

void start_redirecting_stdout_stderr() {
    if (log_redirected) return;
    log_redirected = true;

    setvbuf(stdout, nullptr, _IOLBF, 0);
    setvbuf(stderr, nullptr, _IONBF, 0);

    if (pipe(pfd_stdout) == 0) {
        dup2(pfd_stdout[1], STDOUT_FILENO);
        pthread_create(&thr_stdout, nullptr, log_thread_fn, nullptr);
        pthread_detach(thr_stdout);
    }

    if (pipe(pfd_stderr) == 0) {
        dup2(pfd_stderr[1], STDERR_FILENO);
        pthread_create(&thr_stderr, nullptr, log_thread_fn, reinterpret_cast<void*>(1));
        pthread_detach(thr_stderr);
    }
}

std::string jstring_to_std(JNIEnv* env, jstring jstr) {
    if (!jstr) return "";
    const char* raw = env->GetStringUTFChars(jstr, nullptr);
    std::string out = raw ? raw : "";
    if (raw) env->ReleaseStringUTFChars(jstr, raw);
    return out;
}

}  // namespace

extern "C" JNIEXPORT jint JNICALL
Java_app_jixen_media_NodeRuntime_startNodeWithArguments(
    JNIEnv* env,
    jobject /* thiz */,
    jobjectArray arguments,
    jstring jDataDir,
    jstring jCacheDir,
    jstring jWorkDir
) {
    const std::string dataDir = jstring_to_std(env, jDataDir);
    const std::string cacheDir = jstring_to_std(env, jCacheDir);
    const std::string workDir = jstring_to_std(env, jWorkDir);

    if (!dataDir.empty()) {
        setenv("JIXEN_DATA_DIR", dataDir.c_str(), 1);
        const std::string deviceFile = dataDir + "/jixen-device.json";
        setenv("JIXEN_DEVICE_FILE", deviceFile.c_str(), 1);
    }
    if (!cacheDir.empty()) {
        setenv("TMPDIR", cacheDir.c_str(), 1);
    }
    setenv("JIXEN_FORCE_HTTP_BUS", "1", 1);
    setenv("JIXEN_BUS_PORT", "18550", 1);

    if (!workDir.empty()) {
        chdir(workDir.c_str());
    }

    const jsize argc = env->GetArrayLength(arguments);
    std::vector<std::string> args;
    args.reserve(static_cast<size_t>(argc));

    size_t totalBytes = 0;
    for (jsize i = 0; i < argc; ++i) {
        auto jarg = static_cast<jstring>(env->GetObjectArrayElement(arguments, i));
        std::string s = jstring_to_std(env, jarg);
        env->DeleteLocalRef(jarg);
        totalBytes += s.size() + 1;
        args.push_back(std::move(s));
    }

    // Pack all argv strings into one contiguous buffer as required by libuv uv_setup_args.
    std::vector<char> contiguous(totalBytes > 0 ? totalBytes : 1, '\0');
    std::vector<char*> argv(static_cast<size_t>(argc) + 1, nullptr);

    char* cursor = contiguous.data();
    for (jsize i = 0; i < argc; ++i) {
        const std::string& s = args[static_cast<size_t>(i)];
        argv[static_cast<size_t>(i)] = cursor;
        std::memcpy(cursor, s.c_str(), s.size() + 1);
        cursor += s.size() + 1;
    }

    start_redirecting_stdout_stderr();
    __android_log_print(ANDROID_LOG_INFO, LOG_TAG, "Starting embedded Node.js service (argc=%d)", argc);

    return node::Start(static_cast<int>(argc), argv.data());
}

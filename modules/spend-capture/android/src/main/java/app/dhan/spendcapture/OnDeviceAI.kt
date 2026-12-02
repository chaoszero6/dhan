package app.dhan.spendcapture

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.util.Log
import com.google.ai.edge.litert.Accelerator
import com.google.ai.edge.litert.CompiledModel
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Tier A — category classifier on LiteRT CompiledModel. Tries NPU (Qualcomm QNN / MediaTek NeuroPilot / Tensor),
 * then GPU, then CPU, and remembers which one bound. Model contract (see scripts/train-classifier):
 *   input  float32[1, 128]  — lower-cased text as code points (0 = pad, clipped to 0..255)
 *   output float32[1, N]    — softmax over labels in assets/dhan_labels.txt
 *
 * Tier B — strict-JSON extraction with an on-device LLM: Gemini Nano (ML Kit GenAI / AICore) first,
 * else Gemma via LiteRT-LM if the user downloaded it. Every path fails soft (returns null).
 */
object OnDeviceAI {
  private const val TAG = "DhanAI"
  private const val MODEL = "dhan_classifier.tflite"
  private const val LABELS = "dhan_labels.txt"
  private const val SEQ = 128
  private const val GEMMA_FILE = "gemma.litertlm"

  private var model: CompiledModel? = null
  private var bound: String = "unavailable"
  private var labels: List<String> = emptyList()
  private var loadTried = false

  @Synchronized
  private fun ensureClassifier(ctx: Context) {
    if (loadTried) return
    loadTried = true
    labels = try {
      ctx.assets.open(LABELS).bufferedReader().readLines().map { it.trim() }.filter { it.isNotEmpty() }
    } catch (e: Exception) {
      Log.i(TAG, "No classifier labels bundled — keyword rules only"); return
    }
    val attempts = listOf("npu" to Accelerator.NPU, "gpu" to Accelerator.GPU, "cpu" to Accelerator.CPU)
    for ((name, acc) in attempts) {
      if (name == "npu" && (Build.VERSION.SDK_INT < 31 || !Build.SUPPORTED_ABIS.contains("arm64-v8a"))) continue
      try {
        model = CompiledModel.create(ctx.assets, MODEL, CompiledModel.Options(acc))
        bound = name
        Log.i(TAG, "Classifier bound to $name")
        return
      } catch (e: Throwable) {
        Log.i(TAG, "Accelerator $name unavailable: ${e.message}")
      }
    }
  }

  fun npuVendor(): String {
    val m = if (Build.VERSION.SDK_INT >= 31) Build.SOC_MANUFACTURER.lowercase() else Build.HARDWARE.lowercase()
    return when {
      m.contains("qti") || m.contains("qualcomm") || m.startsWith("qcom") -> "qualcomm"
      m.contains("mediatek") || m.startsWith("mt") -> "mediatek"
      m.contains("google") -> "google"
      else -> "unknown"
    }
  }

  fun soc(): String = if (Build.VERSION.SDK_INT >= 31) "${Build.SOC_MANUFACTURER} ${Build.SOC_MODEL}" else Build.HARDWARE

  @Synchronized
  fun classify(ctx: Context, text: String): Map<String, Any>? {
    ensureClassifier(ctx)
    val m = model ?: return null
    if (labels.isEmpty()) return null
    val input = FloatArray(SEQ)
    text.lowercase().take(SEQ).forEachIndexed { i, ch -> input[i] = ch.code.coerceIn(0, 255).toFloat() }
    return try {
      val inBufs = m.createInputBuffers()
      val outBufs = m.createOutputBuffers()
      inBufs[0].writeFloat(input)
      m.run(inBufs, outBufs)
      val probs = outBufs[0].readFloat()
      inBufs.forEach { it.close() }
      outBufs.forEach { it.close() }
      var best = 0
      for (i in probs.indices) if (probs[i] > probs[best]) best = i
      mapOf("label" to labels.getOrElse(best) { "other" }, "confidence" to probs[best].toDouble(), "accelerator" to bound)
    } catch (e: Throwable) {
      Log.w(TAG, "classify failed", e); null
    }
  }

  // ---------------- Tier B ----------------
  private suspend fun nanoStatus(): String = try {
    when (Generation.getClient().checkStatus()) {
      FeatureStatus.AVAILABLE -> "available"
      FeatureStatus.DOWNLOADABLE -> "downloadable"
      FeatureStatus.DOWNLOADING -> "downloading"
      else -> "unavailable"
    }
  } catch (e: Throwable) {
    "unavailable"
  }

  private fun gemmaFile(ctx: Context) = File(ctx.filesDir, GEMMA_FILE)

  suspend fun info(ctx: Context): Map<String, Any> {
    ensureClassifier(ctx)
    return mapOf(
      "classifier" to bound,
      "npuVendor" to npuVendor(),
      "geminiNano" to nanoStatus(),
      "gemma" to if (gemmaFile(ctx).exists()) "ready" else "not_downloaded",
      "soc" to soc(),
    )
  }

  private var gemma: Engine? = null

  suspend fun llm(ctx: Context, prompt: String): String? {
    // 1) Gemini Nano
    if (nanoStatus() == "available") {
      try {
        val r = Generation.getClient().generateContent(prompt)
        val text = r.candidates.firstOrNull()?.text
        if (!text.isNullOrBlank()) return text
      } catch (e: Throwable) {
        Log.i(TAG, "Gemini Nano failed: ${e.message}")
      }
    }
    // 2) Gemma via LiteRT-LM (NPU → GPU → CPU)
    val f = gemmaFile(ctx)
    if (!f.exists()) return null
    return try {
      val engine = gemma ?: run {
        var e: Engine? = null
        for (backend in listOf<() -> Backend>({ Backend.NPU(nativeLibraryDir = ctx.applicationInfo.nativeLibraryDir) }, { Backend.GPU() }, { Backend.CPU() })) {
          try {
            e = Engine(EngineConfig(modelPath = f.absolutePath, backend = backend())).also { it.initialize() }
            break
          } catch (t: Throwable) {
            Log.i(TAG, "LiteRT-LM backend failed: ${t.message}")
          }
        }
        e
      } ?: return null
      gemma = engine
      engine.createConversation().use { conv -> conv.sendMessage(prompt).toString() }
    } catch (e: Throwable) {
      Log.w(TAG, "Gemma failed", e); null
    }
  }

  /** Downloads the Gemma .litertlm file over an unmetered network only. */
  fun downloadGemma(ctx: Context, url: String): Boolean {
    val cm = ctx.getSystemService(ConnectivityManager::class.java)
    val caps = cm?.getNetworkCapabilities(cm.activeNetwork)
    if (caps == null || !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)) return false
    val tmp = File(ctx.filesDir, "$GEMMA_FILE.part")
    return try {
      val conn = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 15000; readTimeout = 30000 }
      if (conn.responseCode !in 200..299) return false
      conn.inputStream.use { input -> tmp.outputStream().use { input.copyTo(it, 1 shl 16) } }
      tmp.renameTo(gemmaFile(ctx))
    } catch (e: Throwable) {
      tmp.delete(); false
    }
  }
}

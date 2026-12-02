package app.dhan.spendcapture

import android.Manifest
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import android.provider.Telephony
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class SpendCaptureModule : Module() {
  private val ctx get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SpendCapture")

    // Which capture sources this build ships with (the config plugin can strip them at build time).
    Constant("smsCaptureAvailable") {
      val c = appContext.reactContext ?: return@Constant false
      try {
        c.packageManager.getPackageInfo(c.packageName, PackageManager.GET_PERMISSIONS)
          .requestedPermissions?.contains(Manifest.permission.RECEIVE_SMS) == true
      } catch (e: Exception) {
        false
      }
    }

    Constant("notificationCaptureAvailable") {
      val c = appContext.reactContext ?: return@Constant false
      try {
        c.packageManager.getServiceInfo(ComponentName(c, PaymentNotificationListener::class.java), 0)
        true
      } catch (e: PackageManager.NameNotFoundException) {
        false
      }
    }

    AsyncFunction("hasSmsPermission") {
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED &&
        ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
    }

    AsyncFunction("requestSmsPermission") { promise: Promise ->
      val perms = appContext.permissions ?: return@AsyncFunction promise.resolve(false)
      perms.askForPermissions({ result ->
        promise.resolve(result.values.all { it.status == PermissionsStatus.GRANTED })
      }, Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS)
    }

    AsyncFunction("isNotificationAccessGranted") {
      NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.packageName)
    }

    AsyncFunction("openNotificationAccessSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).apply {
        putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, ComponentName(ctx, PaymentNotificationListener::class.java).flattenToString())
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        ctx.startActivity(intent)
      } catch (e: Exception) {
        ctx.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    AsyncFunction("setCaptureEnabled") { sms: Boolean, notifications: Boolean, packages: List<String> ->
      CapturePrefs.save(ctx, sms, notifications, packages)
    }

    /** One-time backfill: inbox messages since `sinceMs` from bank-like senders. Bodies are returned, not stored. */
    AsyncFunction("readSmsInbox") Coroutine { sinceMs: Double, limit: Int ->
      withContext(Dispatchers.IO) {
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) return@withContext emptyList<Map<String, Any?>>()
        val out = mutableListOf<Map<String, Any?>>()
        ctx.contentResolver.query(
          Telephony.Sms.Inbox.CONTENT_URI,
          arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE),
          "${Telephony.Sms.DATE} >= ?",
          arrayOf(sinceMs.toLong().toString()),
          "${Telephony.Sms.DATE} DESC",
        )?.use { c ->
          while (c.moveToNext() && out.size < limit) {
            val sender = c.getString(0) ?: continue
            val body = c.getString(1) ?: continue
            if (!Senders.isBank(sender) || !Senders.looksFinancial(body)) continue
            out += mapOf("source" to "sms", "sender" to sender, "body" to body, "timestamp" to c.getLong(2).toDouble())
          }
        }
        out
      }
    }

    AsyncFunction("drainQueue") Coroutine { ->
      withContext(Dispatchers.IO) { CaptureStore.get(ctx).drain() }
    }

    AsyncFunction("getAcceleratorInfo") Coroutine { ->
      withContext(Dispatchers.Default) { OnDeviceAI.info(ctx) }
    }

    AsyncFunction("classify") Coroutine { text: String ->
      withContext(Dispatchers.Default) { OnDeviceAI.classify(ctx, text) }
    }

    AsyncFunction("llmExtract") Coroutine { prompt: String ->
      withContext(Dispatchers.Default) { OnDeviceAI.llm(ctx, prompt) }
    }

    AsyncFunction("downloadGemma") Coroutine { url: String? ->
      withContext(Dispatchers.IO) { if (url.isNullOrBlank()) false else OnDeviceAI.downloadGemma(ctx, url) }
    }
  }
}

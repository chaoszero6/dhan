package app.dhan.spendcapture

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * Small native queue. The SMS receiver and notification listener run while the JS app is closed,
 * so they write here; JS drains it on the next app open. Raw text is deleted once drained.
 */
class CaptureStore private constructor(ctx: Context) : SQLiteOpenHelper(ctx, "dhan_capture.db", null, 1) {
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      "CREATE TABLE queue (id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, sender TEXT NOT NULL, " +
        "title TEXT, body TEXT NOT NULL, ts INTEGER NOT NULL, hash TEXT NOT NULL UNIQUE)"
    )
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {}

  fun enqueue(source: String, sender: String, title: String?, body: String, ts: Long) {
    // Same notification text is often re-posted (progress updates) → hash-dedupe per minute.
    val hash = "$source|$sender|${body.hashCode()}|${ts / 60_000}"
    val v = ContentValues().apply {
      put("source", source); put("sender", sender); put("title", title); put("body", body); put("ts", ts); put("hash", hash)
    }
    writableDatabase.insertWithOnConflict("queue", null, v, SQLiteDatabase.CONFLICT_IGNORE)
  }

  @Synchronized
  fun drain(): List<Map<String, Any?>> {
    val out = mutableListOf<Map<String, Any?>>()
    val db = writableDatabase
    db.beginTransaction()
    try {
      db.rawQuery("SELECT id, source, sender, title, body, ts FROM queue ORDER BY ts", null).use { c ->
        while (c.moveToNext()) {
          out += mapOf(
            "source" to c.getString(1),
            "sender" to c.getString(2),
            "title" to c.getString(3),
            "body" to c.getString(4),
            "timestamp" to c.getLong(5).toDouble(),
          )
        }
      }
      db.delete("queue", null, null)
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
    return out
  }

  companion object {
    @Volatile private var instance: CaptureStore? = null
    fun get(ctx: Context): CaptureStore = instance ?: synchronized(this) {
      instance ?: CaptureStore(ctx.applicationContext).also { instance = it }
    }
  }
}

/** User toggles, readable from the receiver/listener without JS running. */
object CapturePrefs {
  private const val FILE = "dhan_capture_prefs"
  fun smsEnabled(ctx: Context) = ctx.getSharedPreferences(FILE, Context.MODE_PRIVATE).getBoolean("sms", false)
  fun notificationsEnabled(ctx: Context) = ctx.getSharedPreferences(FILE, Context.MODE_PRIVATE).getBoolean("notif", false)
  fun packages(ctx: Context): Set<String> = ctx.getSharedPreferences(FILE, Context.MODE_PRIVATE).getStringSet("packages", emptySet()) ?: emptySet()
  fun save(ctx: Context, sms: Boolean, notif: Boolean, packages: List<String>) {
    ctx.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
      .putBoolean("sms", sms).putBoolean("notif", notif).putStringSet("packages", packages.toSet()).apply()
  }
}

/** Indian commercial sender IDs look like "VM-HDFCBK", "AX-SBIUPI-S", "JD-ICICIT". Personal numbers are ignored. */
object Senders {
  private val header = Regex("^[A-Z]{2}-[A-Z0-9]{3,9}(-[A-Z])?$", RegexOption.IGNORE_CASE)
  private val bankish = Regex("BK|BNK|BANK|UPI|CARD|PAY|SBI|HDFC|ICICI|AXIS|KOTAK|IDFC|YES|INDUS|CANARA|PNB|BOB|UNION|FED|RBL|AU|PAYTM|AMEX|CITI|SC", RegexOption.IGNORE_CASE)
  fun isBank(sender: String): Boolean {
    val s = sender.trim()
    if (s.any { it.isDigit() } && s.count { it.isDigit() } >= 8) return false // phone number
    return header.matches(s) || bankish.containsMatchIn(s)
  }
  /** Cheap pre-filter: drop OTP / promo before anything is stored. */
  private val otp = Regex("\\b(otp|one time password|verification code|do not share)\\b", RegexOption.IGNORE_CASE)
  private val money = Regex("(rs\\.?|inr|₹)\\s?[0-9]", RegexOption.IGNORE_CASE)
  fun looksFinancial(body: String) = money.containsMatchIn(body) && !otp.containsMatchIn(body)
}

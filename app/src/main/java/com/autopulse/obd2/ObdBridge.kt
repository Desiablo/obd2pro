package com.autopulse.obd2

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.hardware.usb.UsbManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap

class ObdBridge(private val context: Context) {

    private var transport: ElmTransport? = null
    private val bleDevices = ConcurrentHashMap<String, String>()
    private var bleScanning = false

    private fun bluetoothAdapter(): BluetoothAdapter? {
        val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        return bm?.adapter
    }

    @SuppressLint("MissingPermission")
    @JavascriptInterface
    fun getPairedDevices(): String {
        val arr = JSONArray()
        try {
            val adapter = bluetoothAdapter() ?: return arr.toString()
            val bonded: Set<BluetoothDevice> = adapter.bondedDevices ?: emptySet()
            for (dev in bonded) {
                val obj = JSONObject()
                obj.put("name", dev.name ?: "Bluetooth Device")
                obj.put("address", dev.address)
                arr.put(obj)
            }
        } catch (_: Exception) {
        }
        return arr.toString()
    }

    @SuppressLint("MissingPermission")
    @JavascriptInterface
    fun scanBleDevices(): String {
        val adapter = bluetoothAdapter() ?: return "[]"
        val scanner = adapter.bluetoothLeScanner ?: return "[]"
        if (!bleScanning) {
            bleScanning = true
            val cb = object : ScanCallback() {
                override fun onScanResult(callbackType: Int, result: ScanResult) {
                    val dev = result.device ?: return
                    val name = dev.name ?: result.scanRecord?.deviceName ?: return
                    bleDevices[dev.address] = name
                }
            }
            try {
                scanner.startScan(cb)
                Handler(Looper.getMainLooper()).postDelayed({
                    try { scanner.stopScan(cb) } catch (_: Exception) {}
                    bleScanning = false
                }, 4000)
            } catch (_: Exception) {
                bleScanning = false
            }
        }
        val arr = JSONArray()
        for ((addr, name) in bleDevices) {
            val obj = JSONObject()
            obj.put("name", name)
            obj.put("address", addr)
            arr.put(obj)
        }
        return arr.toString()
    }

    @JavascriptInterface
    fun getUsbDevices(): String {
        val arr = JSONArray()
        try {
            val um = context.getSystemService(Context.USB_SERVICE) as UsbManager
            for (dev in um.deviceList.values) {
                val obj = JSONObject()
                obj.put("deviceId", dev.deviceId)
                obj.put("name", dev.productName ?: "USB OBD2 (${String.format("%04X:%04X", dev.vendorId, dev.productId)})")
                obj.put("vid", dev.vendorId)
                obj.put("pid", dev.productId)
                arr.put(obj)
            }
        } catch (_: Exception) {
        }
        return arr.toString()
    }

    @JavascriptInterface
    fun connect(mode: String, target: String, extra: String): String {
        val res = JSONObject()
        try {
            transport?.disconnect()
            val adapter = bluetoothAdapter()
            val nextTransport: ElmTransport = when (mode.lowercase()) {
                "bt", "bluetooth" -> {
                    if (adapter == null) throw IllegalStateException("Bluetooth недоступен на устройстве")
                    BluetoothClassicTransport(adapter, target)
                }
                "ble" -> {
                    if (adapter == null) throw IllegalStateException("Bluetooth LE недоступен на устройстве")
                    BleTransport(context, adapter, target)
                }
                "wifi" -> {
                    val parts = target.split(":")
                    val host = parts.getOrNull(0)?.ifBlank { "192.168.0.10" } ?: "192.168.0.10"
                    val port = parts.getOrNull(1)?.toIntOrNull() ?: 35000
                    WifiTransport(context, host, port)
                }
                "usb" -> {
                    val id = target.toIntOrNull() ?: throw IllegalStateException("Неверный ID USB устройства")
                    val baud = extra.toIntOrNull() ?: 38400
                    UsbSerialTransport(context, id, baud)
                }
                else -> throw IllegalArgumentException("Неизвестный тип подключения: $mode")
            }
            nextTransport.connect()
            transport = nextTransport
            res.put("ok", true)
            res.put("name", nextTransport.name)
        } catch (e: Exception) {
            transport = null
            res.put("ok", false)
            res.put("error", e.message ?: e.javaClass.simpleName)
        }
        return res.toString()
    }

    @JavascriptInterface
    fun sendCommand(cmd: String, timeoutMs: Int): String {
        val res = JSONObject()
        try {
            val t = transport ?: throw IllegalStateException("Сканер не подключён")
            val t0 = System.currentTimeMillis()
            val out = t.sendCommand(cmd, timeoutMs.toLong().coerceAtLeast(300L))
            val latency = System.currentTimeMillis() - t0
            res.put("ok", true)
            res.put("data", out)
            res.put("latencyMs", latency)
        } catch (e: Exception) {
            res.put("ok", false)
            res.put("error", e.message ?: "Ошибка обмена с ELM327")
        }
        return res.toString()
    }

    @JavascriptInterface
    fun flushBuffer(): String {
        return try {
            transport?.clearBuffer()
            "{\"ok\":true}"
        } catch (e: Exception) {
            "{\"ok\":false,\"error\":\"${e.message}\"}"
        }
    }

    @JavascriptInterface
    fun playAlertBeep() {
        try {
            val tg = ToneGenerator(AudioManager.STREAM_ALARM, 90)
            tg.startTone(ToneGenerator.TONE_PROP_BEEP2, 300)
            Handler(Looper.getMainLooper()).postDelayed({
                try { tg.release() } catch (_: Exception) {}
            }, 400)
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun saveExportFile(filename: String, mimeType: String, content: String): String {
        val res = JSONObject()
        try {
            val safeName = filename.replace(Regex("[^A-Za-z0-9._-]"), "_")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/AutoPulse_OBD2")
                }
                val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Не удалось создать файл в Загрузках")
                context.contentResolver.openOutputStream(uri)?.use { out ->
                    out.write(content.toByteArray(Charsets.UTF_8))
                }
                res.put("ok", true)
                res.put("path", "Загрузки/AutoPulse_OBD2/$safeName")
            } else {
                val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "AutoPulse_OBD2")
                if (!dir.exists()) dir.mkdirs()
                val file = File(dir, safeName)
                file.writeText(content, Charsets.UTF_8)
                res.put("ok", true)
                res.put("path", file.absolutePath)
            }
        } catch (e: Exception) {
            res.put("ok", false)
            res.put("error", e.message ?: "Ошибка сохранения файла")
        }
        return res.toString()
    }

    @JavascriptInterface
    fun shareText(title: String, text: String) {
        try {
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, title)
                putExtra(Intent.EXTRA_TEXT, text)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val chooser = Intent.createChooser(intent, title).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(chooser)
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun disconnect(): String {
        try {
            transport?.disconnect()
        } catch (_: Exception) {
        }
        transport = null
        return "{\"ok\":true}"
    }
}

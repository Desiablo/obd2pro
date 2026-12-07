package com.autopulse.obd2

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager

class UsbSerialTransport(
    private val context: Context,
    private val deviceId: Int,
    private val baudRate: Int = 38400
) : ElmTransport {

    private var connection: UsbDeviceConnection? = null
    private var usbInterface: UsbInterface? = null
    private var epIn: UsbEndpoint? = null
    private var epOut: UsbEndpoint? = null

    override val name: String = "USB OTG (#$deviceId)"
    override val isConnected: Boolean get() = connection != null && epIn != null && epOut != null

    override fun connect() {
        disconnect()
        val manager = context.getSystemService(Context.USB_SERVICE) as UsbManager
        val device: UsbDevice = manager.deviceList.values.firstOrNull { it.deviceId == deviceId }
            ?: throw IllegalStateException("USB адаптер не найден")

        if (!manager.hasPermission(device)) {
            val pi = PendingIntent.getBroadcast(
                context,
                0,
                Intent("com.autopulse.obd2.USB_PERMISSION"),
                PendingIntent.FLAG_IMMUTABLE
            )
            manager.requestPermission(device, pi)
            throw IllegalStateException("Подтвердите доступ к USB в окне Android и нажмите Подключить ещё раз")
        }

        val conn = manager.openDevice(device) ?: throw IllegalStateException("Не удалось открыть USB устройство")
        var selectedIface: UsbInterface? = null
        var inEndpoint: UsbEndpoint? = null
        var outEndpoint: UsbEndpoint? = null

        for (i in 0 until device.interfaceCount) {
            val iface = device.getInterface(i)
            var foundIn: UsbEndpoint? = null
            var foundOut: UsbEndpoint? = null
            for (e in 0 until iface.endpointCount) {
                val ep = iface.getEndpoint(e)
                if (ep.type == UsbConstants.USB_ENDPOINT_XFER_BULK) {
                    if (ep.direction == UsbConstants.USB_DIR_IN) foundIn = ep
                    if (ep.direction == UsbConstants.USB_DIR_OUT) foundOut = ep
                }
            }
            if (foundIn != null && foundOut != null) {
                selectedIface = iface
                inEndpoint = foundIn
                outEndpoint = foundOut
                break
            }
        }

        val iface = selectedIface ?: run {
            conn.close()
            throw IllegalStateException("Не найдены Bulk endpoints на USB адаптере")
        }
        conn.claimInterface(iface, true)

        val lineCoding = byteArrayOf(
            (baudRate and 0xff).toByte(),
            ((baudRate shr 8) and 0xff).toByte(),
            ((baudRate shr 16) and 0xff).toByte(),
            ((baudRate shr 24) and 0xff).toByte(),
            0x00, 0x00, 0x08
        )
        conn.controlTransfer(0x21, 0x20, 0, 0, lineCoding, lineCoding.size, 500)
        conn.controlTransfer(0x21, 0x22, 0x03, 0, null, 0, 500)
        conn.controlTransfer(0x40, 0x00, 0, 0, null, 0, 500)
        conn.controlTransfer(0x40, 0x03, 0x4138, 0, null, 0, 500)

        connection = conn
        usbInterface = iface
        epIn = inEndpoint
        epOut = outEndpoint
    }

    override fun clearBuffer() {
        val conn = connection ?: return
        val inp = epIn ?: return
        val buf = ByteArray(64)
        while (conn.bulkTransfer(inp, buf, buf.size, 15) > 0) {
            // drain stale bytes
        }
    }

    override fun sendCommand(cmd: String, timeoutMs: Long): String {
        val conn = connection ?: throw IllegalStateException("USB не подключён")
        val out = epOut ?: throw IllegalStateException("USB OUT не готов")
        val inp = epIn ?: throw IllegalStateException("USB IN не готов")

        clearBuffer()
        val data = (cmd.trim() + "\r").toByteArray(Charsets.US_ASCII)
        conn.bulkTransfer(out, data, data.size, 1000)

        val sb = StringBuilder()
        val buf = ByteArray(64)
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            val read = conn.bulkTransfer(inp, buf, buf.size, 80)
            if (read > 0) {
                val start = if (read >= 2 && (buf[0].toInt() and 0xFF) == 0x01 && (buf[1].toInt() and 0xFF) == 0x60) 2 else 0
                for (i in start until read) {
                    val ch = (buf[i].toInt() and 0xFF).toChar()
                    if (ch == '>') {
                        return sb.toString()
                            .replace("\r", "\n")
                            .lines()
                            .map { it.trim() }
                            .filter { it.isNotEmpty() && !it.equals(cmd.trim(), ignoreCase = true) }
                            .joinToString("\n")
                    }
                    sb.append(ch)
                }
            }
        }
        return sb.toString().replace("\r", "\n").trim()
    }

    override fun disconnect() {
        try { usbInterface?.let { connection?.releaseInterface(it) } } catch (_: Exception) {}
        try { connection?.close() } catch (_: Exception) {}
        connection = null
        usbInterface = null
        epIn = null
        epOut = null
    }
}

package com.autopulse.obd2

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothSocket
import java.io.InputStream
import java.io.OutputStream
import java.util.UUID

class BluetoothClassicTransport(
    private val adapter: BluetoothAdapter,
    private val address: String
) : ElmTransport {

    companion object {
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    }

    private var socket: BluetoothSocket? = null
    private var input: InputStream? = null
    private var output: OutputStream? = null

    override val name: String = "Bluetooth SPP ($address)"

    override val isConnected: Boolean
        get() = socket?.isConnected == true

    @SuppressLint("MissingPermission")
    override fun connect() {
        disconnect()
        if (adapter.isDiscovering) {
            adapter.cancelDiscovery()
        }
        val device: BluetoothDevice = adapter.getRemoteDevice(address)
        val sock = try {
            device.createRfcommSocketToServiceRecord(SPP_UUID)
        } catch (_: Exception) {
            device.createInsecureRfcommSocketToServiceRecord(SPP_UUID)
        }
        try {
            sock.connect()
        } catch (_: Exception) {
            try { sock.close() } catch (_: Exception) {}
            val fallback = device.javaClass
                .getMethod("createRfcommSocket", Int::class.javaPrimitiveType)
                .invoke(device, 1) as BluetoothSocket
            fallback.connect()
            socket = fallback
            input = fallback.inputStream
            output = fallback.outputStream
            return
        }
        socket = sock
        input = sock.inputStream
        output = sock.outputStream
    }

    override fun clearBuffer() {
        val inp = input ?: return
        try {
            while (inp.available() > 0) {
                inp.read()
            }
        } catch (_: Exception) {
        }
    }

    override fun sendCommand(cmd: String, timeoutMs: Long): String {
        val out = output ?: throw IllegalStateException("Bluetooth не подключён")
        val inp = input ?: throw IllegalStateException("Bluetooth не подключён")

        clearBuffer()

        val payload = (cmd.trim() + "\r").toByteArray(Charsets.US_ASCII)
        out.write(payload)
        out.flush()

        val sb = StringBuilder()
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            if (inp.available() > 0) {
                val b = inp.read()
                if (b < 0) break
                val ch = b.toChar()
                if (ch == '>') break
                sb.append(ch)
            } else {
                Thread.sleep(8)
            }
        }
        return sb.toString()
            .replace("\r", "\n")
            .lines()
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.equals(cmd.trim(), ignoreCase = true) }
            .joinToString("\n")
    }

    override fun disconnect() {
        try { input?.close() } catch (_: Exception) {}
        try { output?.close() } catch (_: Exception) {}
        try { socket?.close() } catch (_: Exception) {}
        input = null
        output = null
        socket = null
    }
}

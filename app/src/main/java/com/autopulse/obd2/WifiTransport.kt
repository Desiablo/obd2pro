package com.autopulse.obd2

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket

class WifiTransport(
    private val context: Context,
    private val host: String = "192.168.0.10",
    private val port: Int = 35000
) : ElmTransport {

    private var socket: Socket? = null
    private var input: InputStream? = null
    private var output: OutputStream? = null

    override val name: String = "Wi-Fi ($host:$port)"
    override val isConnected: Boolean
        get() = socket?.isConnected == true && socket?.isClosed == false

    override fun connect() {
        disconnect()
        val sock = Socket()
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val wifiNet = cm.allNetworks.firstOrNull { net ->
            cm.getNetworkCapabilities(net)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
        }
        wifiNet?.bindSocket(sock)
        sock.soTimeout = 3000
        sock.connect(InetSocketAddress(host, port), 4000)
        socket = sock
        input = sock.getInputStream()
        output = sock.getOutputStream()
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
        val out = output ?: throw IllegalStateException("Wi-Fi не подключён")
        val inp = input ?: throw IllegalStateException("Wi-Fi не подключён")

        clearBuffer()
        out.write((cmd.trim() + "\r").toByteArray(Charsets.US_ASCII))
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

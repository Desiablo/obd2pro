package com.autopulse.obd2

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.os.Build
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class BleTransport(
    private val context: Context,
    private val adapter: BluetoothAdapter,
    private val address: String
) : ElmTransport {

    companion object {
        private val CCCD_UUID: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
        private val KNOWN_SERVICES = listOf(
            UUID.fromString("0000fff0-0000-1000-8000-00805f9b34fb"),
            UUID.fromString("0000ffe0-0000-1000-8000-00805f9b34fb"),
            UUID.fromString("6e400001-b5a3-f393-e0a9-e50e24dcca9e"),
            UUID.fromString("e7810a71-73ae-499d-8c15-faa9aef0c3f2")
        )
    }

    private var gatt: BluetoothGatt? = null
    private var writeChar: BluetoothGattCharacteristic? = null
    private var notifyChar: BluetoothGattCharacteristic? = null
    @Volatile private var connected = false
    private val rxLock = Object()
    private val rxBuffer = StringBuilder()

    override val name: String = "BLE ($address)"
    override val isConnected: Boolean get() = connected

    override fun clearBuffer() {
        synchronized(rxLock) {
            rxBuffer.clear()
        }
    }

    @SuppressLint("MissingPermission")
    override fun connect() {
        disconnect()
        val device = adapter.getRemoteDevice(address)
        val readyLatch = CountDownLatch(1)
        var connectError: String? = null

        val callback = object : BluetoothGattCallback() {
            override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    g.discoverServices()
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    connected = false
                    connectError = "BLE отключился (status=$status)"
                    readyLatch.countDown()
                }
            }

            override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    connectError = "Ошибка поиска сервисов BLE ($status)"
                    readyLatch.countDown()
                    return
                }
                val candidates = g.services.sortedBy { svc ->
                    val idx = KNOWN_SERVICES.indexOf(svc.uuid)
                    if (idx >= 0) idx else 100
                }
                for (svc in candidates) {
                    var w: BluetoothGattCharacteristic? = null
                    var n: BluetoothGattCharacteristic? = null
                    for (ch in svc.characteristics) {
                        val props = ch.properties
                        if ((props and BluetoothGattCharacteristic.PROPERTY_WRITE) != 0 ||
                            (props and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0
                        ) {
                            w = ch
                        }
                        if ((props and BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0 ||
                            (props and BluetoothGattCharacteristic.PROPERTY_INDICATE) != 0
                        ) {
                            n = ch
                        }
                    }
                    if (w != null && n != null) {
                        writeChar = w
                        notifyChar = n
                        break
                    }
                }
                val nChar = notifyChar
                if (writeChar == null || nChar == null) {
                    connectError = "Не найдены GATT характеристики ELM327"
                    readyLatch.countDown()
                    return
                }
                g.setCharacteristicNotification(nChar, true)
                val desc = nChar.getDescriptor(CCCD_UUID)
                if (desc != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        g.writeDescriptor(desc, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
                    } else {
                        @Suppress("DEPRECATION")
                        desc.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                        @Suppress("DEPRECATION")
                        g.writeDescriptor(desc)
                    }
                } else {
                    connected = true
                    readyLatch.countDown()
                }
            }

            override fun onDescriptorWrite(g: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
                connected = true
                readyLatch.countDown()
            }

            @Suppress("DEPRECATION")
            override fun onCharacteristicChanged(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
                val chunk = characteristic.value?.toString(Charsets.US_ASCII) ?: return
                synchronized(rxLock) {
                    rxBuffer.append(chunk)
                    rxLock.notifyAll()
                }
            }

            override fun onCharacteristicChanged(
                g: BluetoothGatt,
                characteristic: BluetoothGattCharacteristic,
                value: ByteArray
            ) {
                val chunk = value.toString(Charsets.US_ASCII)
                synchronized(rxLock) {
                    rxBuffer.append(chunk)
                    rxLock.notifyAll()
                }
            }
        }

        gatt = device.connectGatt(context, false, callback)
        if (!readyLatch.await(10, TimeUnit.SECONDS)) {
            disconnect()
            throw IllegalStateException("Таймаут подключения BLE")
        }
        if (!connected) {
            disconnect()
            throw IllegalStateException(connectError ?: "Не удалось подключиться по BLE")
        }
    }

    @SuppressLint("MissingPermission")
    override fun sendCommand(cmd: String, timeoutMs: Long): String {
        val g = gatt ?: throw IllegalStateException("BLE не подключён")
        val w = writeChar ?: throw IllegalStateException("BLE write недоступен")
        clearBuffer()
        val bytes = (cmd.trim() + "\r").toByteArray(Charsets.US_ASCII)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val writeType = if ((w.properties and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0) {
                BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
            } else {
                BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
            }
            g.writeCharacteristic(w, bytes, writeType)
        } else {
            @Suppress("DEPRECATION")
            w.value = bytes
            @Suppress("DEPRECATION")
            g.writeCharacteristic(w)
        }

        val deadline = System.currentTimeMillis() + timeoutMs
        synchronized(rxLock) {
            while (System.currentTimeMillis() < deadline) {
                val idx = rxBuffer.indexOf(">")
                if (idx >= 0) {
                    val raw = rxBuffer.substring(0, idx)
                    rxBuffer.clear()
                    return raw.replace("\r", "\n")
                        .lines()
                        .map { it.trim() }
                        .filter { it.isNotEmpty() && !it.equals(cmd.trim(), ignoreCase = true) }
                        .joinToString("\n")
                }
                val wait = deadline - System.currentTimeMillis()
                if (wait > 0) rxLock.wait(wait.coerceAtMost(50))
            }
            val partial = rxBuffer.toString()
            rxBuffer.clear()
            return partial.replace("\r", "\n").trim()
        }
    }

    @SuppressLint("MissingPermission")
    override fun disconnect() {
        connected = false
        try { gatt?.disconnect() } catch (_: Exception) {}
        try { gatt?.close() } catch (_: Exception) {}
        gatt = null
        writeChar = null
        notifyChar = null
    }
}

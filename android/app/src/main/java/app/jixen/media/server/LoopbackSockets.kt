package app.jixen.media.server

import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket

object LoopbackSockets {
    val IPV4_LOOPBACK: InetAddress =
        InetAddress.getByAddress("127.0.0.1", byteArrayOf(127, 0, 0, 1))

    fun bind(port: Int, backlog: Int = 32): ServerSocket {
        val socket = ServerSocket()
        socket.reuseAddress = true
        socket.bind(InetSocketAddress(IPV4_LOOPBACK, port), backlog)
        return socket
    }
}

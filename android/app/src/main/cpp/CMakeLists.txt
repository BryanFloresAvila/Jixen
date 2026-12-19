cmake_minimum_required(VERSION 3.22.1)
project("jixen_node_bridge")

set(LIBNODE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../../../../libnode")

add_library(libnode SHARED IMPORTED)
set_target_properties(
    libnode
    PROPERTIES IMPORTED_LOCATION
    "${LIBNODE_DIR}/bin/${ANDROID_ABI}/libnode.so"
)

add_library(
    jixen_node_bridge
    SHARED
    native-lib.cpp
)

target_include_directories(
    jixen_node_bridge
    PRIVATE
    "${LIBNODE_DIR}/include/node"
)

target_compile_features(jixen_node_bridge PRIVATE cxx_std_17)

find_library(log-lib log)

target_link_libraries(
    jixen_node_bridge
    libnode
    ${log-lib}
)

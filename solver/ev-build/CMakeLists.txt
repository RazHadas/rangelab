# Builds console_solver from TexasSolver's "console" branch (the code behind the released
# console_solver.exe) plus patch_upstream.py, which adds per-hand EV export.
# Used by .github/workflows/build-solver.yml; UPSTREAM is the TexasSolver checkout.
#
# Why not master: master's sources compute EVs already, but built here they solved the same
# input ~4x slower per iteration and started from a different exploitability (295% vs 64% at
# iteration 0), so they are not the solver that produced RangeLab's data.
cmake_minimum_required(VERSION 3.16)
project(console_solver_ev CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()
set(CMAKE_CXX_FLAGS_RELEASE "-O3 -DNDEBUG")

set(UPSTREAM "${CMAKE_CURRENT_SOURCE_DIR}/upstream" CACHE PATH "TexasSolver console-branch checkout")

find_package(OpenMP)
add_subdirectory(${UPSTREAM}/ext/fmt ${CMAKE_BINARY_DIR}/fmt EXCLUDE_FROM_ALL)

file(GLOB lib_src
  ${UPSTREAM}/src/*.cpp
  ${UPSTREAM}/src/compairer/*.cpp
  ${UPSTREAM}/src/nodes/*.cpp
  ${UPSTREAM}/src/ranges/*.cpp
  ${UPSTREAM}/src/tools/*.cpp
  ${UPSTREAM}/src/trainable/*.cpp
  ${UPSTREAM}/src/solver/*.cpp
  ${UPSTREAM}/src/runtime/*.cpp)
list(FILTER lib_src EXCLUDE REGEX ".*/console\\.cpp$")

add_library(TexasSolverCore STATIC ${lib_src})
target_include_directories(TexasSolverCore PUBLIC ${UPSTREAM}/include ${UPSTREAM} ${UPSTREAM}/ext/fmt/include)
target_link_libraries(TexasSolverCore PUBLIC fmt::fmt)
if(OpenMP_CXX_FOUND)
  target_link_libraries(TexasSolverCore PUBLIC OpenMP::OpenMP_CXX)
else()
  # MinGW GCC ships libgomp; CMake sometimes fails to detect it
  target_compile_options(TexasSolverCore PUBLIC -fopenmp)
  target_link_options(TexasSolverCore PUBLIC -fopenmp)
endif()
message(STATUS "Compiler: ${CMAKE_CXX_COMPILER_ID} ${CMAKE_CXX_COMPILER_VERSION}, OpenMP found: ${OpenMP_CXX_FOUND}")

add_executable(console_solver ${UPSTREAM}/src/console.cpp)
target_link_libraries(console_solver TexasSolverCore)
if(WIN32)
  target_link_options(console_solver PRIVATE -static)   # one exe, no MinGW DLLs to ship
endif()

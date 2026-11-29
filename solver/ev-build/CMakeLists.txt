# Builds console_solver from TexasSolver's master sources (which compute per-hand EVs),
# without the GUI. Used by .github/workflows/build-solver.yml; UPSTREAM is the TexasSolver checkout.
cmake_minimum_required(VERSION 3.16)
project(console_solver_ev CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()
set(CMAKE_CXX_FLAGS_RELEASE "-O3")

set(UPSTREAM "${CMAKE_CURRENT_SOURCE_DIR}/upstream" CACHE PATH "TexasSolver source checkout")

find_package(OpenMP)
find_package(Qt5 COMPONENTS Core REQUIRED)   # the solver core logs through qDebug/QString

file(GLOB lib_src
  ${UPSTREAM}/src/*.cpp
  ${UPSTREAM}/src/compairer/*.cpp
  ${UPSTREAM}/src/nodes/*.cpp
  ${UPSTREAM}/src/ranges/*.cpp
  ${UPSTREAM}/src/tools/*.cpp
  ${UPSTREAM}/src/trainable/*.cpp
  ${UPSTREAM}/src/solver/*.cpp
  ${UPSTREAM}/src/runtime/*.cpp)
# GUI-only or alternative entry points
list(FILTER lib_src EXCLUDE REGEX ".*/(console|api|library)\\.cpp$")
list(FILTER lib_src EXCLUDE REGEX ".*/runtime/qsolverjob\\.cpp$")

add_library(TexasSolverCore STATIC ${lib_src})
target_include_directories(TexasSolverCore PUBLIC ${UPSTREAM} ${UPSTREAM}/include)
target_link_libraries(TexasSolverCore PUBLIC Qt5::Core)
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

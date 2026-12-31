// Run once per position so an invalidated object in the old implementation
// never reaches a second erase or the array's normal destruction path.
#include <Jolt/Jolt.h>
#include <Jolt/Core/Array.h>
#include <cstdio>
#include <cstdlib>

struct Probe {
    static inline int moves = 0, destructors = 0;
    int value;

    explicit Probe(int n) : value(n) {}
    Probe(const Probe &) = default;
    Probe(Probe &&other) noexcept : value(other.value) { ++moves; }
    ~Probe() { ++destructors; }
};

int main(int argc, char **argv) {
    if (argc != 2 || argv[1][0] < '0' || argv[1][0] > '3' || argv[1][1]) {
        std::fprintf(stderr, "Usage: %s 0|1|2|3\n", argv[0]);
        return 2;
    }
    const int p = argv[1][0] - '0';
    JPH::Array<Probe> values({Probe(1), Probe(2), Probe(3)});
    auto it = values.begin() + p;
    Probe::moves = Probe::destructors = 0;
    auto result = values.erase(it, it);
    std::printf("p=%d size=%zu same_iterator=%d moves=%d destructors=%d\n",
                p, values.size(), int(result == it), Probe::moves, Probe::destructors);
    if (Probe::moves || Probe::destructors) {
        std::fflush(stdout);
        std::_Exit(1);
    }
    return result == it && values.size() == 3 && values[0].value == 1
        && values[1].value == 2 && values[2].value == 3 ? 0 : 1;
}

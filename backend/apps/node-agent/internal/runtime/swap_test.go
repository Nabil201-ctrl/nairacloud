package runtime

import "testing"

func TestMemorySwapLimitMbAddsBudget(t *testing.T) {
	if got := MemorySwapLimitMb(512); got != 512+InstanceSwapBudgetMb {
		t.Fatalf("got %d", got)
	}
	if got := MemorySwapLimitMb(0); got != InstanceSwapBudgetMb {
		t.Fatalf("zero ram: got %d", got)
	}
}

func TestSwapBudgetBytesIs2G(t *testing.T) {
	if swapBudgetBytes() != 2*1024*1024*1024 {
		t.Fatalf("got %d, want 2GiB", swapBudgetBytes())
	}
}

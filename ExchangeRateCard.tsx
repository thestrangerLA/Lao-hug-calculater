import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Currency, ExchangeRates } from "@/types";
import { TrendingUp, Calculator, ArrowRightLeft, RefreshCw } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const formatNumber = (num: number) => new Intl.NumberFormat('en-US').format(num);

export function ExchangeRateCard({ 
    totalCost, 
    rates, 
    onRatesChange,
    profitPercentage,
    onProfitPercentageChange,
    numPeople
}: { 
    totalCost: Record<Currency, number>; 
    rates: ExchangeRates; 
    onRatesChange: (rates: ExchangeRates) => void;
    profitPercentage: number;
    onProfitPercentageChange: (val: number) => void;
    numPeople: number;
}) {
    const [selectedCurrency, setSelectedCurrency] = useState<Currency>('LAK');

    const handleRateChange = (from: Currency, to: Currency, value: string) => {
        const numValue = parseFloat(value) || 0;
        const newRates = { ...rates };
        newRates[from] = { ...newRates[from], [to]: numValue };
        onRatesChange(newRates);
    };

    const calculateTotalInSelected = () => {
        let total = totalCost[selectedCurrency];
        (Object.keys(totalCost) as Currency[]).forEach(curr => {
            if (curr !== selectedCurrency) {
                total += totalCost[curr] * (rates[curr]?.[selectedCurrency] || 0);
            }
        });
        return total;
    };

    const totalInSelected = calculateTotalInSelected();
    const costPerPerson = totalInSelected / (numPeople || 1);
    const totalWithProfit = totalInSelected * (1 + profitPercentage / 100);
    const profitAmount = totalWithProfit - totalInSelected;

    const currencies: Currency[] = ['USD', 'THB', 'CNY', 'LAK'];

    return (
        <div className="space-y-10">
            {/* Calculation Summary Section */}
            <Card className="border border-black/5 shadow-premium print:shadow-none rounded-[2rem] print:rounded-2xl bg-white overflow-hidden relative group">
                <CardHeader className="pb-4 pt-8 print:pt-4 px-8 print:px-6 border-b border-black/5 bg-black/[0.02]">
                    <div className="flex items-center justify-between mb-6 print:mb-2">
                        <CardTitle className="text-2xl print:text-lg font-black tracking-tight text-black">
                            สรุปการคำนวณ
                        </CardTitle>
                        <div className="p-2 bg-black text-white rounded-xl print:hidden">
                            <Calculator className="h-5 w-5" />
                        </div>
                    </div>

                    <div className="space-y-6 print:space-y-2">
                        <div className="space-y-3 print:hidden">
                            <Label className="text-[10px] font-black text-black/40 uppercase tracking-[0.2em]">เลือกสกุลเงินสรุป</Label>
                            <Tabs value={selectedCurrency} onValueChange={(val) => setSelectedCurrency(val as Currency)} className="w-full">
                                <TabsList className="grid grid-cols-4 bg-black/5 p-1 rounded-2xl h-12 border border-transparent">
                                    {currencies.map(curr => (
                                        <TabsTrigger key={curr} value={curr} className="rounded-xl font-black text-xs data-[state=active]:bg-black data-[state=active]:text-white data-[state=active]:shadow-sm transition-all">{curr}</TabsTrigger>
                                    ))}
                                </TabsList>
                            </Tabs>
                        </div>

                        <div className="hidden print:flex items-center gap-2 mb-1">
                            <p className="text-[8px] font-black text-black/40 uppercase tracking-widest">สกุลเงินสรุป: <span className="text-black">{selectedCurrency}</span></p>
                        </div>

                        <div className="space-y-1 print:space-y-0 pt-2 print:pt-0">
                            <p className="text-[10px] print:text-[8px] font-black text-black/40 uppercase tracking-[0.2em]">ต้นทุนรวม (TOTAL COST)</p>
                            <div className="flex items-baseline gap-3 print:gap-1.5">
                                <span className="text-5xl print:text-3xl font-black tracking-tighter text-black">{formatNumber(Math.round(totalInSelected))}</span>
                                <span className="text-xl print:text-sm font-black text-black">{selectedCurrency}</span>
                            </div>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="p-8 print:p-6 space-y-8 print:space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-6 print:gap-4">
                        <div className="space-y-3 print:space-y-1">
                            <Label className="text-[10px] print:text-[8px] font-black text-black/40 uppercase tracking-wider">ต้นทุน/คน</Label>
                            <div className="h-14 print:h-10 bg-black/5 rounded-2xl print:rounded-xl flex items-center px-5 print:px-4 border border-transparent shadow-inner">
                                <span className="text-2xl print:text-lg font-black tracking-tight text-black">{formatNumber(Math.round(costPerPerson))}</span>
                                <span className="ml-2 text-sm print:text-[10px] font-bold text-black/60">{selectedCurrency}</span>
                            </div>
                        </div>
                        <div className="space-y-3 print:space-y-1">
                            <Label className="text-[10px] print:text-[8px] font-black text-black/40 uppercase tracking-wider">กำไรคาดหมาย (%)</Label>
                            <div className="print:hidden">
                                <Input 
                                    type="number" 
                                    value={profitPercentage} 
                                    onChange={e => onProfitPercentageChange(parseFloat(e.target.value) || 0)} 
                                    className="h-14 bg-black/5 border-transparent focus:bg-white focus:ring-2 focus:ring-black/20 transition-all rounded-2xl font-black text-2xl text-black text-center shadow-inner" 
                                />
                            </div>
                            <div className="hidden print:flex h-10 bg-black/5 rounded-xl items-center justify-center font-black text-lg text-black shadow-inner">
                                {profitPercentage}%
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4 print:space-y-1">
                        <Label className="text-[10px] print:text-[8px] font-black text-black/40 uppercase tracking-wider">ราคาขายรวม (TOTAL SELLING)</Label>
                        <div className="relative">
                            <div className="h-20 print:h-14 bg-black/5 rounded-2xl print:rounded-xl flex items-center px-8 print:px-6 border-2 border-black/10 transition-all shadow-sm">
                                <span className="text-4xl print:text-2xl font-black tracking-tight text-black">{formatNumber(Math.round(totalWithProfit))}</span>
                            </div>
                            <div className="absolute right-8 print:right-6 top-1/2 -translate-y-1/2 text-xl print:text-sm font-black text-black/40">
                                {selectedCurrency}
                            </div>
                        </div>
                    </div>

                    <div className="bg-black/5 p-8 print:p-4 rounded-[2rem] print:rounded-2xl border border-black/10 flex justify-between items-center shadow-sm">
                        <div className="flex items-center gap-4 print:gap-2">
                            <div className="p-3 print:p-2 bg-black text-white rounded-2xl print:rounded-lg">
                                <TrendingUp className="h-6 w-6 print:h-4 print:w-4" />
                            </div>
                            <div>
                                <span className="text-xl print:text-sm font-black text-black block">กำไรสุทธิ</span>
                                <span className="text-[10px] print:text-[8px] font-black text-black/60 uppercase tracking-widest leading-none">Net Profit</span>
                            </div>
                        </div>
                        <span className="text-3xl print:text-xl font-black tracking-tight text-black">
                            {formatNumber(Math.round(profitAmount))} <span className="text-lg print:text-sm">{selectedCurrency}</span>
                        </span>
                    </div>
                </CardContent>
            </Card>

            {/* Exchange Rates Grid Section */}
            <div className="space-y-6 print:hidden">
                <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-black text-white rounded-xl">
                            <ArrowRightLeft className="h-5 w-5" />
                        </div>
                        <h2 className="text-2xl font-black tracking-tight text-black">อัตราแลกเปลี่ยน</h2>
                    </div>
                    <p className="text-sm font-bold text-black/60 ml-11">ระบบจะบันทึกอัตโนมัติเมื่อมีการเปลี่ยนแปลง</p>
                </div>

                <div className="grid grid-cols-1 gap-4">
                    {currencies.map(from => (
                        <Card key={from} className="border border-black/5 shadow-soft rounded-2xl bg-white overflow-hidden hover:shadow-premium transition-all">
                            <CardContent className="p-6 flex flex-col md:flex-row items-center gap-6">
                                <div className="flex items-center gap-3 min-w-[120px]">
                                    <span className="text-lg font-black text-black">1 {from} =</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1 w-full">
                                    {currencies.filter(to => to !== from).map(to => (
                                        <div key={to} className="relative group">
                                            <Input 
                                                type="number" 
                                                value={rates[from][to]} 
                                                onChange={e => handleRateChange(from, to, e.target.value)}
                                                className="h-12 pr-12 bg-black/5 border-transparent focus:bg-white focus:ring-2 focus:ring-black/20 transition-all rounded-xl font-black text-lg text-black shadow-inner"
                                            />
                                            <div className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black text-black/40 uppercase tracking-widest">
                                                {to}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        </div>
    );
}

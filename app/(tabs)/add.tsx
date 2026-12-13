import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform, TouchableOpacity, Modal, RefreshControl, TextInput } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { addSaleEntry, getSalesByPhone, Sale, getLatestNameByPhone, getUniqueCustomers, CustomerInfo } from '@/database/salesRepo';
import { getCustomerDue, updateCustomerDue, setCustomerDue } from '@/database/duesRepo';
import { saveOrderForm, OrderFormItem } from '@/database/orderFormRepo';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/theme';
import { useAppTheme } from '@/context/theme-context';
import { validateSaleInput } from '@/utils/validation';
import { Switch } from 'react-native';

export default function AddEntryScreen() {
  const { colorScheme } = useAppTheme();
  const theme = Colors[colorScheme];

  // ─── Tab ────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<'addEntry' | 'orderForm'>('addEntry');

  // ─── Add Entry State ─────────────────────────────────────────────────
  const [phone, setPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [saleDate, setSaleDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [entries, setEntries] = useState([{ id: Date.now().toString(), productName: '', price: '', quantity: '1' }]);
  const [loading, setLoading] = useState(false);
  
  // Dues State
  const [isDueEnabled, setIsDueEnabled] = useState(false);
  const [newDueAmount, setNewDueAmount] = useState('');
  const [previousDue, setPreviousDue] = useState(0);
  const [isMoneyReceivedEnabled, setIsMoneyReceivedEnabled] = useState(false);
  const [moneyReceived, setMoneyReceived] = useState('');
  const [didHePaid, setDidHePaid] = useState(false); // Default to false for Credit Billing
  
  // Autocomplete / History State
  const [customerHistory, setCustomerHistory] = useState<Sale[]>([]);
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);
  const [allCustomers, setAllCustomers] = useState<CustomerInfo[]>([]);
  const [phoneSuggestions, setPhoneSuggestions] = useState<CustomerInfo[]>([]);
  const [nameSuggestions, setNameSuggestions] = useState<CustomerInfo[]>([]);
  const [showPhoneSuggestions, setShowPhoneSuggestions] = useState(false);
  const [showNameSuggestions, setShowNameSuggestions] = useState(false);

  // ─── Order Form State ─────────────────────────────────────────────
  const [supplierPhone, setSupplierPhone] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [orderItems, setOrderItems] = useState([{ id: Date.now().toString(), productName: '', qty: '1' }]);
  const [orderFormDate] = useState(new Date());
  const [showOrderReceipt, setShowOrderReceipt] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [isRefreshingOrder, setIsRefreshingOrder] = useState(false);
  const orderReceiptRef = useRef<View>(null);

  // ─── Sharing State ───────────────────────────────────────────────────
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const receiptRef = useRef(null);

  // 1. Initial Load: Fetch all customers for autocomplete
  useEffect(() => {
    loadAllCustomers();
  }, []);

  const loadAllCustomers = async () => {
    const customers = await getUniqueCustomers();
    setAllCustomers(customers);
  };

  // 2. Fetch History when phone changes
  useEffect(() => {
    const fetchHistory = async () => {
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.length >= 10) {
        const sales = await getSalesByPhone(cleanPhone);
        const uniqueSales = [];
        const seen = new Set();
        for (const s of sales) {
          if (!seen.has(s.product_name.toLowerCase())) {
            seen.add(s.product_name.toLowerCase());
            uniqueSales.push(s);
          }
        }
        setCustomerHistory(uniqueSales);
      } else {
        setCustomerHistory([]);
      }
    };
    fetchHistory();
  }, [phone]);

  // Total amount
  // Items Total (without dues)
  const itemsTotal = useMemo(() => {
    const total = entries.reduce((sum, e) => {
      const p = parseFloat(e.price) || 0;
      const q = parseFloat(e.quantity) || 0;
      return sum + (p * q);
    }, 0);
    return Math.round(total * 100) / 100;
  }, [entries]);

  // Grand Total (Final Balance Owed)
  // didHePaid does NOT affect this — it only tells the app whether to save the bill as a due.
  const grandTotal = useMemo(() => {
    const due = isDueEnabled ? (parseFloat(newDueAmount) || 0) : 0;
    const received = isMoneyReceivedEnabled ? (parseFloat(moneyReceived) || 0) : 0;
    return Math.round((itemsTotal + previousDue + due - received) * 100) / 100;
  }, [itemsTotal, previousDue, isDueEnabled, newDueAmount, isMoneyReceivedEnabled, moneyReceived]);

  const handlePhoneChange = (val: string) => {
    setPhone(val);
    if (val.length > 0) {
      const filtered = allCustomers.filter(c => c.phone_number.startsWith(val));
      setPhoneSuggestions(filtered);
      setShowPhoneSuggestions(filtered.length > 0);
    } else {
      setShowPhoneSuggestions(false);
    }
  };

  const handleNameChange = (val: string) => {
    setCustomerName(val);
    if (val.length > 0) {
      const filtered = allCustomers.filter(c => 
        (c.customer_name || '').toLowerCase().includes(val.toLowerCase())
      );
      setNameSuggestions(filtered);
      setShowNameSuggestions(filtered.length > 0);
    } else {
      setShowNameSuggestions(false);
    }
  };

  const selectCustomer = async (c: CustomerInfo) => {
    setPhone(c.phone_number);
    setCustomerName(c.customer_name || '');
    setShowPhoneSuggestions(false);
    setShowNameSuggestions(false);

    // Fetch previous due
    const due = await getCustomerDue(c.phone_number);
    setPreviousDue(due);
    // Removed auto-toggle on: if (due > 0) setIsDueEnabled(true);
  };

  const addProductField = () => {
    setEntries([...entries, { id: Date.now().toString(), productName: '', price: '', quantity: '1' }]);
  };

  const removeProductField = (id: string) => {
    if (entries.length > 1) {
      setEntries(entries.filter(e => e.id !== id));
    }
  };

  const updateEntry = (id: string, field: 'productName' | 'price' | 'quantity', value: string) => {
    setEntries(prev => prev.map(e => e.id === id ? { ...e, [field]: value } : e));
  };

  const fillEntryFromHistory = (id: string, sale: Sale) => {
    setEntries(prev => prev.map(e => e.id === id ? { 
      ...e, 
      productName: sale.product_name, 
      price: sale.sold_price.toString(),
      quantity: (sale.quantity || 1).toString()
    } : e));
    setActiveSuggestionId(null);
  };

  const performSave = async (showSuccessAlert = true) => {
    const isoDate = saleDate.toISOString();
    const validated = entries.map(e => 
      validateSaleInput(phone, customerName, e.productName, e.price, e.quantity, isoDate)
    );
    
    for (const v of validated) {
      await addSaleEntry(v.phone, v.customerName, v.productName, v.price, v.quantity, v.date);
    }

    // Logic for Updating Dues (v0.8.2):
    // Total New Balance = (Items + Old Due + New Manual Due) - Money Received
    // Actually, updateCustomerDue adds to existing, but it's cleaner to use setCustomerDue for exact balance sync.
    const addDueValue = isDueEnabled ? (parseFloat(newDueAmount) || 0) : 0;
    const receivedValue = isMoneyReceivedEnabled ? (parseFloat(moneyReceived) || 0) : 0;
    
    // We update the customer's standing debt to the calculated remaining balance.
    // Important: We use setCustomerDue here to ensure the database matches the receipt exactly.
    await setCustomerDue(phone, customerName || 'Customer', grandTotal);
    
    if (showSuccessAlert) {
      Alert.alert('Saved', 'Purchase records saved successfully.');
    }
    
    resetForm();
  };

  const resetForm = () => {
    setEntries([{ id: Date.now().toString(), productName: '', price: '', quantity: '1' }]);
    setPhone('');
    setCustomerName('');
    setSaleDate(new Date());
    setIsDueEnabled(false);
    setNewDueAmount('');
    setPreviousDue(0);
    setIsMoneyReceivedEnabled(false);
    setMoneyReceived('');
    setDidHePaid(false);
    loadAllCustomers();
  };

  const resetOrderForm = () => {
    setIsRefreshingOrder(true);
    setSupplierPhone('');
    setSupplierName('');
    setOrderItems([{ id: Date.now().toString(), productName: '', qty: '1' }]);
    setTimeout(() => setIsRefreshingOrder(false), 400);
  };

  const handleSave = async () => {
    try {
      setLoading(true);
      await performSave(true);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Validation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    try {
      if (!receiptRef.current) return;
      
      setLoading(true);

      // 1. Wait for layout stability
      await new Promise(resolve => setTimeout(resolve, 300));

      // 2. Capture the screenshot
      const uri = await captureRef(receiptRef, { 
        format: 'png', 
        quality: 1,
        result: 'tmpfile'
      });
      
      // 3. Close modal first to avoid re-renders while clearing
      setShowReceiptModal(false);

      // 4. Save to database
      await performSave(false);
      
      // 5. Share
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      } else {
        Alert.alert('Not Available', 'Sharing is not supported.');
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to process receipt');
    } finally {
      setLoading(false);
    }
  };

  // ─── Order Form Handlers ─────────────────────────────────────────────

  const addOrderItem = () => {
    setOrderItems(prev => [...prev, { id: Date.now().toString(), productName: '', qty: '1' }]);
  };

  const removeOrderItem = (id: string) => {
    setOrderItems(prev => prev.length > 1 ? prev.filter(i => i.id !== id) : prev);
  };

  const updateOrderItem = (id: string, field: 'productName' | 'qty', value: string) => {
    setOrderItems(prev => prev.map(i => i.id === id ? { ...i, [field]: value } : i));
  };


  const handleSaveAndShareOrder = async () => {
    const validItems = orderItems.filter(i => i.productName.trim() && parseInt(i.qty) > 0);
    if (validItems.length === 0) {
      Alert.alert('Empty Order', 'Please add at least one product with a valid quantity.');
      return;
    }
    try {
      setIsSavingOrder(true);

      // Save to DB first
      const items: OrderFormItem[] = validItems.map(i => ({
        product_name: i.productName.trim(),
        quantity: parseInt(i.qty) || 1,
      }));
      await saveOrderForm(supplierPhone, supplierName, items, orderFormDate.toISOString());

      // Show preview modal for capture
      setShowOrderReceipt(true);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to save order.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleShareOrderReceipt = async () => {
    try {
      if (!orderReceiptRef.current) return;
      setIsSavingOrder(true);
      await new Promise(resolve => setTimeout(resolve, 300));
      const uri = await captureRef(orderReceiptRef, { format: 'png', quality: 1, result: 'tmpfile' });
      setShowOrderReceipt(false);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      } else {
        Alert.alert('Saved', 'Order saved to database. Sharing not available on this device.');
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to capture receipt.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView 
        style={[styles.container, { backgroundColor: theme.background }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl 
            refreshing={activeTab === 'addEntry' ? loading : isRefreshingOrder} 
            onRefresh={activeTab === 'addEntry' ? resetForm : resetOrderForm} 
            colors={[theme.tint]} 
            tintColor={theme.tint} 
            progressBackgroundColor={theme.cardBackground}
          />
        }
      >
        {/* ─── Tab Switcher ─── */}
        <View style={[styles.tabBar, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'addEntry' && { backgroundColor: theme.tint }]}
            onPress={() => setActiveTab('addEntry')}
          >
            <Ionicons name="receipt-outline" size={16} color={activeTab === 'addEntry' ? '#fff' : theme.icon} />
            <Text style={[styles.tabBtnText, { color: activeTab === 'addEntry' ? '#fff' : theme.icon }]}>Add Entry</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'orderForm' && { backgroundColor: theme.tint }]}
            onPress={() => setActiveTab('orderForm')}
          >
            <Ionicons name="cart-outline" size={16} color={activeTab === 'orderForm' ? '#fff' : theme.icon} />
            <Text style={[styles.tabBtnText, { color: activeTab === 'orderForm' ? '#fff' : theme.icon }]}>Order Form</Text>
          </TouchableOpacity>
        </View>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/* ─── ADD ENTRY (existing content) ─── */}
        {/* ═══════════════════════════════════════════════════════════ */}
        {activeTab === 'addEntry' && (
          <View style={styles.form}>
          <TouchableOpacity 
            style={[styles.datePickerBtn, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
            onPress={() => setShowDatePicker(true)}
          >
            <Ionicons name="calendar-outline" size={20} color={theme.tint} />
            <Text style={[styles.datePickerText, { color: theme.text }]}>Sale Date: {saleDate.toLocaleDateString()}</Text>
            <Ionicons name="chevron-forward" size={16} color={theme.icon} />
          </TouchableOpacity>

          {showDatePicker && (
            <DateTimePicker
              value={saleDate}
              mode="date"
              display="default"
              onChange={(e, d) => { setShowDatePicker(false); if (d) setSaleDate(d); }}
              themeVariant={colorScheme}
              accentColor={theme.tint}
            />
          )}

          {/* Customer Inputs */}
          <View style={{ zIndex: 100, position: 'relative' }}>
            <Input 
              label="Customer Mobile" 
              placeholder="e.g. 9347471559"
              keyboardType="phone-pad" 
              value={phone} 
              onChangeText={handlePhoneChange} 
              onFocus={() => { handlePhoneChange(phone); setShowNameSuggestions(false); setActiveSuggestionId(null); }}
            />
            {showPhoneSuggestions && (
              <View style={[styles.suggestions, { backgroundColor: theme.cardBackground, borderColor: theme.border, top: 85 }]}>
                {phoneSuggestions.map(c => (
                  <TouchableOpacity key={c.phone_number} style={[styles.sugItem, { borderBottomColor: theme.border }]} onPress={() => selectCustomer(c)}>
                    <Text style={{ color: theme.text }}>{c.phone_number}</Text>
                    {c.customer_name && <Text style={{ color: theme.icon, fontSize: 12 }}>{c.customer_name}</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          <View style={{ zIndex: 90, position: 'relative' }}>
            <Input 
              label="Customer Name" 
              placeholder="e.g. Ram Tej M"
              value={customerName} 
              onChangeText={handleNameChange} 
              onFocus={() => { handleNameChange(customerName); setShowPhoneSuggestions(false); setActiveSuggestionId(null); }}
            />
            {showNameSuggestions && (
              <View style={[styles.suggestions, { backgroundColor: theme.cardBackground, borderColor: theme.border, top: 85 }]}>
                {nameSuggestions.map(c => (
                  <TouchableOpacity key={c.phone_number} style={[styles.sugItem, { borderBottomColor: theme.border }]} onPress={() => selectCustomer(c)}>
                    <Text style={{ color: theme.text }}>{c.customer_name}</Text>
                    <Text style={{ color: theme.icon, fontSize: 12 }}>{c.phone_number}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {/* Entry Fields */}
          {entries.map((entry, idx) => (
            <View key={entry.id} style={[styles.entryBox, { borderColor: theme.border }]}>
              <View style={styles.entryHeader}>
                <Text style={{ color: theme.text, fontWeight: 'bold' }}>Product {idx + 1}</Text>
                {entries.length > 1 && (
                  <TouchableOpacity onPress={() => removeProductField(entry.id)}>
                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                  </TouchableOpacity>
                )}
              </View>

              <View style={{ zIndex: 10, position: 'relative' }}>
                <Input 
                  placeholder="Product Name" 
                  value={entry.productName} 
                  onChangeText={v => { updateEntry(entry.id, 'productName', v); setActiveSuggestionId(entry.id); }}
                  onFocus={() => { setActiveSuggestionId(entry.id); setShowPhoneSuggestions(false); setShowNameSuggestions(false); }}
                />

                {activeSuggestionId === entry.id && entry.productName.length > 1 && (
                  (() => {
                    const filtered = customerHistory.filter(s => 
                      s.product_name.toLowerCase().includes(entry.productName.toLowerCase())
                    );
                    if (filtered.length === 0) return null;
                    return (
                      <View style={[styles.suggestions, { backgroundColor: theme.cardBackground, borderColor: theme.border, top: 60 }]}>
                        {filtered.map(s => (
                          <TouchableOpacity key={s.id} style={[styles.sugItem, { borderBottomColor: theme.border }]} onPress={() => fillEntryFromHistory(entry.id, s)}>
                            <Text style={{ color: theme.text, flex: 1 }}>{s.product_name}</Text>
                            <Text style={{ color: theme.tint }}>₹{s.sold_price}</Text>
                          </TouchableOpacity>
                        ))}
                        </View>
                    );
                  })()
                )}
              </View>

              <View style={styles.row}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Input placeholder="Qty" keyboardType="number-pad" value={entry.quantity} onChangeText={v => updateEntry(entry.id, 'quantity', v)} />
                </View>
                <View style={{ flex: 2 }}>
                  <Input placeholder="Price (₹)" keyboardType="decimal-pad" value={entry.price} onChangeText={v => updateEntry(entry.id, 'price', v)} />
                </View>
              </View>
            </View>
          ))}

          <Button title="+ Add Product" variant="secondary" onPress={addProductField} />

          {/* Dues Section */}
          <View style={[styles.dueContainer, { borderColor: theme.border, backgroundColor: theme.cardBackground + '50', padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 16 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>Add Due Amount to Bill?</Text>
                {previousDue > 0 && (
                  <Text style={{ color: '#EF4444', fontSize: 12, marginTop: 2 }}>Previous Balance: ₹{previousDue}</Text>
                )}
              </View>
              <Switch 
                value={isDueEnabled} 
                onValueChange={setIsDueEnabled}
                trackColor={{ false: '#767577', true: theme.tint + '80' }}
                thumbColor={isDueEnabled ? theme.tint : '#f4f3f4'}
              />
            </View>
            
            {isDueEnabled && (
              <View style={{ marginTop: 12 }}>
                <Input 
                  placeholder="Enter New Due Amount (₹)" 
                  value={newDueAmount} 
                  onChangeText={setNewDueAmount}
                  keyboardType="decimal-pad"
                />
              </View>
            )}
          </View>
          {/* Did He Paid Today? Toggle */}
          <View style={[styles.dueContainer, { borderColor: theme.border, backgroundColor: theme.cardBackground + '30', padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 12 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>Did he Paid?</Text>
                <Text style={{ color: theme.tint, fontSize: 12, marginTop: 2 }}>
                  {didHePaid ? "Payment cleared for this bill." : "Bill amount will be added to Dues."}
                </Text>
              </View>
              <Switch 
                value={didHePaid} 
                onValueChange={setDidHePaid}
                trackColor={{ false: '#767577', true: theme.tint + '80' }}
                thumbColor={didHePaid ? theme.tint : '#f4f3f4'}
              />
            </View>
          </View>

          {/* Money Received Toggle */}
          <View style={[styles.dueContainer, { borderColor: theme.border, backgroundColor: theme.cardBackground + '30', padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 16 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>Money Received!</Text>
                {isMoneyReceivedEnabled && (
                  <Text style={{ color: theme.tint, fontSize: 12, marginTop: 2 }}>Enter amount paid by customer.</Text>
                )}
              </View>
              <Switch 
                value={isMoneyReceivedEnabled} 
                onValueChange={setIsMoneyReceivedEnabled}
                trackColor={{ false: '#767577', true: theme.tint + '80' }}
                thumbColor={isMoneyReceivedEnabled ? theme.tint : '#f4f3f4'}
              />
            </View>
            {isMoneyReceivedEnabled && (
              <Input
                placeholder="Enter Money Received (₹)"
                keyboardType="numeric"
                value={moneyReceived}
                onChangeText={setMoneyReceived}
              />
            )}
          </View>

          <View style={[styles.totalBox, { borderTopColor: theme.border }]}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={[styles.totalLabel, { color: theme.text }]}>Final Balance:</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.totalValue, { color: theme.tint, fontSize: grandTotal > 99999 ? 18 : 22 }]} numberOfLines={1} adjustsFontSizeToFit>₹{grandTotal.toFixed(2)}</Text>
            </View>
          </View>


          <View style={styles.btnRow}>
            <Button title="Share Receipt" variant="secondary" onPress={() => setShowReceiptModal(true)} style={styles.flexBtn} />
            <View style={{ width: 12 }} />
            <Button title="Save Bill" onPress={handleSave} loading={loading} style={styles.flexBtn} />
          </View>
        </View>
        )}

        {/* ═══════════════════════════════════════════════════ */}
        {/* ─── ORDER FORM ─── */}
        {/* ═══════════════════════════════════════════════════ */}
        {activeTab === 'orderForm' && (
          <View style={styles.form}>
            {/* Supplier Info */}
            <View style={[styles.orderInfoBox, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <Text style={[styles.sectionLabel, { color: theme.text }]}>Order To (Supplier)</Text>
              <Input
                label="Supplier / Shop Name"
                value={supplierName}
                onChangeText={setSupplierName}
                placeholder="e.g. Raaj Associates"
              />
              <Input
                label="Supplier Mobile (Optional)"
                value={supplierPhone}
                onChangeText={setSupplierPhone}
                keyboardType="phone-pad"
                placeholder="e.g. 9876543210"
              />  
            </View>

            {/* Product Rows */}
            <Text style={[styles.sectionLabel, { color: theme.text, marginTop: 12 }]}>Products to Order</Text>
            {orderItems.map((item, idx) => (
              <View key={item.id} style={[styles.orderRow, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                <Text style={[styles.orderRowNum, { color: theme.icon }]}>{idx + 1}.</Text>
                <TextInput
                  style={[styles.orderProductInput, { color: theme.text, borderColor: theme.border }]}
                  placeholder="Product name"
                  placeholderTextColor={theme.icon}
                  value={item.productName}
                  onChangeText={v => updateOrderItem(item.id, 'productName', v)}
                />
                <TextInput
                  style={[styles.orderQtyInput, { color: theme.text, borderColor: theme.border }]}
                  placeholder="Qty"
                  placeholderTextColor={theme.icon}
                  value={item.qty}
                  onChangeText={v => updateOrderItem(item.id, 'qty', v)}
                  keyboardType="numeric"
                />
                <TouchableOpacity onPress={() => removeOrderItem(item.id)} style={styles.removeBtn}>
                  <Ionicons name="close-circle" size={22} color="#EF4444" />
                </TouchableOpacity>
              </View>
            ))}

            {/* Add Product Row */}
            <TouchableOpacity
              style={[styles.addRowBtn, { borderColor: theme.tint }]}
              onPress={addOrderItem}
            >
              <Ionicons name="add-circle-outline" size={20} color={theme.tint} />
              <Text style={[styles.addRowText, { color: theme.tint }]}>Add Product</Text>
            </TouchableOpacity>

            {/* Share Button */}
            <Button
              title="Save & Share Order via WhatsApp"
              onPress={handleSaveAndShareOrder}
              loading={isSavingOrder}
              style={{ marginTop: 20, marginBottom: 30 }}
            />
          </View>
        )}

      </ScrollView>

      <Modal visible={showReceiptModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: theme.background, maxHeight: '90%' }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Receipt Preview</Text>
              <TouchableOpacity onPress={() => setShowReceiptModal(false)}><Ionicons name="close" size={24} color={theme.text} /></TouchableOpacity>
            </View>
            
            <View style={{ marginVertical: 10, flexShrink: 1 }}>
              <ScrollView 
                style={styles.scrollBox} 
                contentContainerStyle={{ padding: 10, paddingBottom: 40 }}
                showsVerticalScrollIndicator={true}
              >
                <View 
                  ref={receiptRef} 
                  style={[styles.receipt, { backgroundColor: '#fff', width: '100%', minHeight: 400 }]} 
                  collapsable={false}
                >
                  <Text style={styles.rTitle}>BeeaBill Receipt</Text>
                  <Text style={styles.rDate}>{saleDate.toLocaleDateString()}</Text>
                  <Text style={styles.rTo}>Customer: {customerName || 'Self'}</Text>
                  <Text style={styles.rTo}>Phone: {phone}</Text>
                  
                  <View style={styles.tHead}>
                    <Text style={[styles.c1, styles.bold]}>SNo.</Text>
                    <Text style={[styles.c2, styles.bold]}>Items</Text>
                    <Text style={[styles.c3, styles.bold]}>Qty</Text>
                    <Text style={[styles.c4, styles.bold]}>PPS</Text>
                    <Text style={[styles.c5, styles.bold]}>FP</Text>
                  </View>
                  {entries.map((e, i) => {
                    const price = parseFloat(e.price) || 0;
                    const qty = parseFloat(e.quantity) || 0;
                    const final = Math.round(price * qty * 100) / 100;
                    return (
                      <View key={e.id} style={styles.tRow}>
                        <Text style={styles.c1}>{i + 1}</Text>
                        <Text style={styles.c2}>{e.productName}</Text>
                        <Text style={styles.c3}>{e.quantity}</Text>
                        <Text style={styles.c4}>₹{price.toFixed(2)}</Text>
                        <Text style={styles.c5}>₹{final.toFixed(2)}</Text>
                      </View>
                    );
                  })}
                  
                  <View style={{ marginTop: 15 }}>
                    <View style={{ height: 1, backgroundColor: '#333', marginBottom: 10 }} />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 15, fontWeight: '500' }}>Total Amount =</Text>
                      <Text style={{ fontSize: 15, fontWeight: '500' }}>₹{itemsTotal.toFixed(2)}</Text>
                    </View>
                    
                    {(isDueEnabled || previousDue > 0 || (isMoneyReceivedEnabled && parseFloat(moneyReceived) > 0)) && (
                      <>
                        {isDueEnabled && (parseFloat(newDueAmount) || 0) > 0 && (
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                            <Text style={{ fontSize: 14 }}>(+) New Due =</Text>
                            <Text style={{ fontSize: 14 }}>₹{(parseFloat(newDueAmount) || 0).toFixed(2)}</Text>
                          </View>
                        )}
                        {previousDue > 0 && (
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                            <Text style={{ fontSize: 14 }}>(+) Old Balance =</Text>
                            <Text style={{ fontSize: 14 }}>₹{previousDue.toFixed(2)}</Text>
                          </View>
                        )}
                        {isMoneyReceivedEnabled && (parseFloat(moneyReceived) || 0) > 0 && (
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                            <Text style={{ fontSize: 14 }}>(-) Cash Received =</Text>
                            <Text style={{ fontSize: 14 }}>₹{(parseFloat(moneyReceived) || 0).toFixed(2)}</Text>
                          </View>
                        )}
                      </>
                    )}
                    <View style={{ height: 1, backgroundColor: '#333', marginVertical: 8 }} />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={[styles.bold, { fontSize: 16 }]}>Final Balance =</Text>
                    <Text style={[styles.bold, { fontSize: 18 }]}>₹{grandTotal.toFixed(2)}</Text>
                  </View>
                </View>
              </ScrollView>
            </View>

            <Button title="Confirm & Send via WhatsApp" onPress={handleShare} style={{ marginTop: 16 }} />
          </View>
        </View>
      </Modal>

      {/* ═══════ ORDER FORM RECEIPT MODAL ═══════ */}
      <Modal visible={showOrderReceipt} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: theme.background, maxHeight: '90%' }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Order Preview</Text>
              <TouchableOpacity onPress={() => setShowOrderReceipt(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>
            <View style={{ marginVertical: 10, flexShrink: 1 }}>
              <ScrollView style={styles.scrollBox} contentContainerStyle={{ padding: 10, paddingBottom: 40 }} showsVerticalScrollIndicator>
                <View ref={orderReceiptRef} style={[styles.receipt, { backgroundColor: '#fff', width: '100%', minHeight: 300 }]} collapsable={false}>
                  <Text style={styles.rTitle}>BeeaBill Order Form</Text>
                  <Text style={styles.rDate}>{orderFormDate.toLocaleDateString()}</Text>
                  {supplierName ? <Text style={styles.rTo}>Supplier: {supplierName}</Text> : null}
                  {supplierPhone ? <Text style={styles.rTo}>Phone: {supplierPhone}</Text> : null}

                  <View style={styles.tHead}>
                    <Text style={[styles.c1, styles.bold]}>SNo.</Text>
                    <Text style={[styles.c2, styles.bold]}>Items</Text>
                    <Text style={[styles.c3, styles.bold]}>Qty</Text>
                  </View>

                  {orderItems.filter(i => i.productName.trim()).map((item, i) => (
                    <View key={item.id} style={styles.tRow}>
                      <Text style={styles.c1}>{i + 1}</Text>
                      <Text style={styles.c2}>{item.productName}</Text>
                      <Text style={styles.c3}>{item.qty}</Text>
                    </View>
                  ))}

                  <View style={{ marginTop: 15 }}>
                    <View style={{ height: 1, backgroundColor: '#333', marginVertical: 8 }} />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={[styles.bold, { fontSize: 14 }]}>Total Items: {orderItems.filter(i => i.productName.trim()).length}</Text>
                      <Text style={[styles.bold, { fontSize: 14 }]}>
                        Total Qty: {orderItems.reduce((s, i) => s + (parseInt(i.qty) || 0), 0)}
                      </Text>
                    </View>
                    <View style={{ height: 1, backgroundColor: '#333', marginVertical: 8 }} />
                  </View>
                </View>
              </ScrollView>
            </View>
            <Button title="Confirm & Send via WhatsApp" onPress={handleShareOrderReceipt} loading={isSavingOrder} style={{ marginTop: 16 }} />
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  form: { paddingBottom: 60 },
  datePickerBtn: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 16 },
  datePickerText: { flex: 1, marginLeft: 10, fontSize: 16 },
  entryBox: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 16, backgroundColor: 'rgba(0,0,0,0.02)' },
  entryHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  row: { flexDirection: 'row', marginTop: 12 },
  dueContainer: { marginTop: 16, padding: 12, borderRadius: 12, borderWidth: 1 },
  totalBox: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 20, borderTopWidth: 1, marginTop: 16 },
  totalLabel: { fontSize: 18, fontWeight: 'bold' },
  totalValue: { fontSize: 22, fontWeight: '800' },

  // ─── Tab Bar ─────────────────────────────────────────
  tabBar: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 16,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
  },
  tabBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },

  // ─── Order Form ──────────────────────────────────────
  orderInfoBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
    gap: 8,
  },
  orderRowNum: {
    fontSize: 14,
    fontWeight: '600',
    width: 24,
    textAlign: 'center',
  },
  orderProductInput: {
    flex: 1,
    fontSize: 14,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  orderQtyInput: {
    width: 60,
    fontSize: 14,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlign: 'center',
  },
  removeBtn: {
    padding: 2,
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    marginTop: 4,
    gap: 8,
  },
  addRowText: {
    fontSize: 15,
    fontWeight: '600',
  },
  btnRow: { flexDirection: 'row', marginTop: 8 },
  flexBtn: { flex: 1 },
  suggestions: { 
    position: 'absolute', 
    width: '100%', 
    zIndex: 100, 
    borderRadius: 12, 
    borderWidth: 1, 
    elevation: 10, 
    shadowColor: '#000', 
    shadowOpacity: 0.3, 
    shadowRadius: 6,
    overflow: 'hidden'
  },
  sugItem: { flexDirection: 'row', padding: 12, borderBottomWidth: 1, justifyContent: 'space-between' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '90%' },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: 'bold' },
  scrollBox: { backgroundColor: '#f0f0f0', borderRadius: 12 },
  receipt: { backgroundColor: 'white', padding: 20, borderRadius: 8, borderWidth: 1, borderColor: '#eee' },
  rTitle: { fontSize: 22, fontWeight: 'bold', textAlign: 'center', color: '#333' },
  rDate: { textAlign: 'center', color: '#666', fontSize: 12, marginBottom: 15 },
  rTo: { fontSize: 14, color: '#444' },
  tHead: { flexDirection: 'row', borderBottomWidth: 1, paddingBottom: 8, marginTop: 15, borderBottomColor: '#333' },
  tRow: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  bold: { fontWeight: 'bold' },
  c1: { width: 35 }, c2: { flex: 1 }, c3: { width: 40, textAlign: 'center' }, c4: { width: 60, textAlign: 'right' }, c5: { width: 70, textAlign: 'right' },
  rFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 15, borderTopWidth: 2, paddingTop: 10, borderTopColor: '#333' },
  footerNote: { textAlign: 'center', marginTop: 20, fontStyle: 'italic', color: '#888' }
});

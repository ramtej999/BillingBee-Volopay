import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Alert, Modal, TextInput } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getAllDues, searchDues, setCustomerDue, DueRecord } from '@/database/duesRepo';
import { Colors } from '@/constants/theme';
import { useAppTheme } from '@/context/theme-context';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatCurrency } from '@/utils/validation';

export default function DuesScreen() {
  const { colorScheme } = useAppTheme();
  const theme = Colors[colorScheme];

  const [dues, setDues] = useState<DueRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Repayment State
  const [selectedDue, setSelectedDue] = useState<DueRecord | null>(null);
  const [repaymentAmount, setRepaymentAmount] = useState('');
  const [showRepaymentModal, setShowRepaymentModal] = useState(false);

  const fetchDues = async (query = searchQuery) => {
    let results;
    if (query.trim()) {
      results = await searchDues(query);
    } else {
      results = await getAllDues();
    }
    setDues(results);
  };

  useFocusEffect(
    useCallback(() => {
      fetchDues();
    }, [searchQuery])
  );

  const onRefresh = async () => {
    setIsRefreshing(true);
    await fetchDues();
    setIsRefreshing(false);
  };

  const handleRecordPayment = (due: DueRecord) => {
    setSelectedDue(due);
    setRepaymentAmount(due.total_due.toString());
    setShowRepaymentModal(true);
  };

  const processRepayment = async () => {
    if (!selectedDue) return;
    
    const amount = parseFloat(repaymentAmount);
    if (isNaN(amount) || amount < 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount.');
      return;
    }

    const currentDue = selectedDue.total_due;
    const remaining = currentDue - amount;
    
    try {
      if (remaining <= 0) {
        await setCustomerDue(selectedDue.phone_number, selectedDue.customer_name, 0);
        Alert.alert('Success', 'Due amount fully cleared!');
      } else {
        await setCustomerDue(selectedDue.phone_number, selectedDue.customer_name, remaining);
        Alert.alert('Success', `Repayment recorded. Remaining: ₹${remaining.toFixed(2)}`);
      }
      setShowRepaymentModal(false);
      fetchDues();
    } catch (e) {
      Alert.alert('Error', 'Failed to update dues.');
    }
  };

  const renderItem = ({ item }: { item: DueRecord }) => (
    <Card style={styles.card}>
      <View style={styles.cardInfo}>
        <View style={styles.avatar}>
          <Text style={[styles.avatarText, { color: theme.tint }]}>
            {(item.customer_name || 'S').charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.name, { color: theme.text }]}>{item.customer_name || 'Unknown'}</Text>
          <Text style={[styles.phone, { color: theme.icon }]}>{item.phone_number}</Text>
          <Text style={[styles.date, { color: theme.icon }]}>Last Updated: {new Date(item.last_updated).toLocaleDateString()}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.dueLabel, { color: theme.icon }]}>Pending Due</Text>
          <Text style={[styles.dueValue, { color: '#EF4444' }]}>₹{item.total_due.toFixed(2)}</Text>
        </View>
      </View>
      <View style={styles.cardActions}>
        <Button 
          title="Record Payment" 
          onPress={() => handleRecordPayment(item)} 
          style={{ flex: 1 }}
          variant="secondary"
        />
      </View>
    </Card>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>Customer Dues</Text>
        <Text style={[styles.subtitle, { color: theme.icon }]}>Track outstanding credits and repayments</Text>
      </View>

      <View style={styles.searchBox}>
        <View style={[styles.searchInputWrapper, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Ionicons name="search" size={20} color={theme.icon} style={{ marginLeft: 12 }} />
          <TextInput 
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search by Name or Mobile"
            placeholderTextColor={theme.icon}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      <FlatList 
        data={dues}
        keyExtractor={item => item.phone_number}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl 
            refreshing={isRefreshing} 
            onRefresh={onRefresh} 
            tintColor={theme.tint} 
            colors={[theme.tint]}
            progressBackgroundColor={theme.cardBackground}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="checkmark-circle-outline" size={64} color={theme.icon} />
            <Text style={[styles.emptyText, { color: theme.icon }]}>No pending dues found!</Text>
          </View>
        }
      />

      <Modal visible={showRepaymentModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: theme.background }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Record Repayment</Text>
              <TouchableOpacity onPress={() => setShowRepaymentModal(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.repayDetails}>
              <Text style={{ color: theme.icon }}>Customer: <Text style={{ color: theme.text, fontWeight: 'bold' }}>{selectedDue?.customer_name}</Text></Text>
              <Text style={{ color: theme.icon, marginTop: 4 }}>Pending: <Text style={{ color: '#EF4444', fontWeight: 'bold' }}>₹{selectedDue?.total_due.toFixed(2)}</Text></Text>
            </View>

            <Input 
              label="Amount Received (₹)"
              placeholder="Enter amount customer paid"
              value={repaymentAmount}
              onChangeText={setRepaymentAmount}
              keyboardType="decimal-pad"
              autoFocus
            />

            <View style={styles.modalActions}>
              <View style={{ flex: 1 }}>
                <Button 
                  title="Cancel" 
                  variant="secondary" 
                  onPress={() => setShowRepaymentModal(false)} 
                />
              </View>
              <View style={{ flex: 2 }}>
                <Button 
                  title="Save Receipt" 
                  onPress={processRepayment} 
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { padding: 20, paddingTop: 40 },
  title: { fontSize: 24, fontWeight: 'bold' },
  subtitle: { fontSize: 14, marginTop: 4 },
  searchBox: { paddingHorizontal: 20, marginBottom: 10 },
  searchInputWrapper: { flexDirection: 'row', alignItems: 'center', height: 48, borderRadius: 12, borderWidth: 1 },
  searchInput: { flex: 1, height: '100%', paddingHorizontal: 10, fontSize: 16 },
  list: { padding: 20, paddingBottom: 100 },
  card: { padding: 16, marginBottom: 16 },
  cardInfo: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.05)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: 'bold' },
  name: { fontSize: 16, fontWeight: 'bold' },
  phone: { fontSize: 13, marginTop: 2 },
  date: { fontSize: 11, marginTop: 4 },
  dueLabel: { fontSize: 10, fontWeight: 'bold' },
  dueValue: { fontSize: 18, fontWeight: 'bold' },
  cardActions: { marginTop: 12, borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 12 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 100 },
  emptyText: { fontSize: 16, marginTop: 12 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { padding: 24, borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold' },
  repayDetails: { marginBottom: 20, padding: 12, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.03)' },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 24 }
});
